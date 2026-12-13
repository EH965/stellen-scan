"""Stellen-Scan: liest alle Karriereseiten aus Supabase, findet neue passende Stellen, schickt eine Mail.

Aufruf:
  python scan/main.py              # normaler Lauf (Supabase + Mail)
  python scan/main.py --dry-run    # nichts speichern, keine Mail, Ergebnis nach out/
  python scan/main.py --dry-run --companies-file companies.json
"""
from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).parent))
import config as C  # noqa: E402
from sources import Job, arbeitsagentur_search, detect, fetch_company, fetch_company_isolated  # noqa: E402

TODAY = date.today()


# ---------------------------------------------------------------- Supabase

class DB:
    def __init__(self, url, key):
        self.base = url.rstrip("/") + "/rest/v1"
        self.h = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"}

    def get(self, table, query=""):
        out, start = [], 0
        while True:
            r = requests.get(f"{self.base}/{table}?{query}", headers=self.h | {"Range": f"{start}-{start + 999}"},
                             timeout=60)
            r.raise_for_status()
            rows = r.json()
            out += rows
            if len(rows) < 1000:
                return out
            start += 1000

    @staticmethod
    def _unique(rows, on_conflict):
        """Doppelte Schlüssel in einer Sendung lehnt Postgres ab ("cannot affect row a second time"): je Schlüssel
        bleibt die letzte Zeile, wie es bei zwei Sendungen nacheinander auch wäre."""
        keys = [k.strip() for k in on_conflict.split(",")]
        seen = {}
        for row in rows:
            seen[tuple(row.get(k) for k in keys)] = row
        return list(seen.values())

    def upsert(self, table, rows, on_conflict):
        rows = self._unique(rows, on_conflict)
        for i in range(0, len(rows), 500):
            r = requests.post(f"{self.base}/{table}?on_conflict={on_conflict}",
                              headers=self.h | {"Prefer": "resolution=merge-duplicates,return=minimal"},
                              data=json.dumps(rows[i:i + 500], default=str), timeout=60)
            if r.status_code >= 300:
                raise RuntimeError(f"Supabase {table}: {r.status_code} {r.text[:300]}")

    def insert_ignore(self, table, rows, on_conflict):
        rows = self._unique(rows, on_conflict)
        for i in range(0, len(rows), 500):
            r = requests.post(f"{self.base}/{table}?on_conflict={on_conflict}",
                              headers=self.h | {"Prefer": "resolution=ignore-duplicates,return=minimal"},
                              data=json.dumps(rows[i:i + 500], default=str), timeout=60)
            if r.status_code >= 300:
                raise RuntimeError(f"Supabase {table}: {r.status_code} {r.text[:300]}")

    def delete(self, table, query):
        if not query:
            raise ValueError("delete ohne Filter")
        r = requests.delete(f"{self.base}/{table}?{query}", headers=self.h | {"Prefer": "return=minimal"}, timeout=60)
        if r.status_code >= 300:
            raise RuntimeError(f"Supabase {table}: {r.status_code} {r.text[:300]}")

    def rpc(self, fn, args):
        r = requests.post(f"{self.base}/rpc/{fn}", headers=self.h, data=json.dumps(args, default=str), timeout=120)
        if r.status_code >= 300:
            raise RuntimeError(f"Supabase rpc {fn}: {r.status_code} {r.text[:300]}")
        return r.json()

    def patch(self, table, query, values):
        r = requests.patch(f"{self.base}/{table}?{query}", headers=self.h | {"Prefer": "return=minimal"},
                           data=json.dumps(values, default=str), timeout=60)
        if r.status_code >= 300:
            raise RuntimeError(f"Supabase {table}: {r.status_code} {r.text[:300]}")


# ---------------------------------------------------------------- Bewertung

def norm_title(t: str) -> str:
    t = t.lower()
    t = re.sub(r"\((?:[mwdfx]|gn|all genders?)[^)]*\)|\b[mwdfx]/[mwdfx]/[mwdfx]\b|all genders|\*", " ", t)
    t = re.sub(r"[^a-z0-9äöüß]+", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def score_title(title: str) -> int:
    if C.TITLE_EXCLUDE.search(title):
        return -1
    s = 0
    hit = False
    for pat, w in C.TITLE_INCLUDE:
        if re.search(pat, title, re.I):
            s += w
            hit = True
    return s if hit and s > 0 else -1


def location_status(job: Job) -> str:
    """'ok', 'grenzfall' oder 'zu weit'."""
    km = job.extra.get("entfernung")
    if km is not None:
        try:
            km = float(km)
            if C.LOCATION_FAR.search(job.location or ""):
                return "zu weit"
            if km <= C.AA_MAX_KM_OK:
                return "ok"
            if km <= C.AA_MAX_KM_BORDER:
                return "grenzfall"
            return "zu weit"
        except (TypeError, ValueError):
            pass
    loc = job.location or ""
    if not loc:
        # Ohne Ortsangabe: im Titel und im Umfeld des Links nach Orten suchen
        ctx = f"{job.title} {job.extra.get('context', '')}"
        far, ok = C.LOCATION_FAR.search(ctx), C.LOCATION_OK.search(ctx)
        if far and not ok:
            return "zu weit"
        if not ok and C.LOCATION_BORDER.search(ctx):
            return "grenzfall"
        return "ok"
    if C.LOCATION_OK.search(loc):
        return "ok"
    if C.LOCATION_BORDER.search(loc):
        return "grenzfall"
    if C.LOCATION_FAR.search(loc):
        return "zu weit"
    if C.LOCATION_GENERIC.search(loc) or len(loc) < 2:
        return "ok"
    return "zu weit"


def classify(job: Job):
    """Gibt (status, score, hinweis) zurück. status: 'passt', 'passt nicht', 'zu weit', 'Zeitarbeit'."""
    if C.EXCLUDED_COMPANIES.search(job.company):
        return "ausgeschlossen", -1, ""
    if job.source == "Arbeitsagentur" and C.AGENCY_PATTERN.search(job.company):
        return "Zeitarbeit", -1, ""
    sc = score_title(job.title)
    if sc < 0:
        return "passt nicht", sc, ""
    loc = location_status(job)
    if loc == "zu weit":
        return "zu weit", sc, ""
    note = "Entfernung prüfen" if loc == "grenzfall" else ""
    if C.SENIOR_PATTERN.search(job.title):
        sc -= 2
        note = (note + "; " if note else "") + "Senior/Lead"
    return "passt", sc, note


# ---------------------------------------------------------------- Mail

def send_mail(subject, body_html):
    key = os.environ.get("RESEND_API_KEY")
    if not key:
        print("Kein RESEND_API_KEY, Mail wird nicht gesendet.")
        return
    r = requests.post("https://api.resend.com/emails", headers={"Authorization": f"Bearer {key}"},
                      json={"from": C.MAIL_FROM, "to": C.MAIL_TO, "subject": subject, "html": body_html},
                      timeout=60)
    print("Mail:", r.status_code, r.text[:200])
    r.raise_for_status()


def fmt_job(j: Job, score: int, note: str, top: bool, desc: str = "") -> str:
    posted = j.posted.strftime("%d.%m.%Y") if j.posted else "unbekannt, heute erstmals gesehen"
    star = "★ " if top else ""
    bits = [f"<b>{star}<a href='{html.escape(j.url)}'>{html.escape(j.title)}</a></b>",
            f"{html.escape(j.company)} · {html.escape(j.location or 'Ort nicht angegeben')}",
            f"Online seit: {posted} ({html.escape(j.source)}) · Geprüft: {TODAY.strftime('%d.%m.%Y')}, live"]
    if desc:
        bits.append(f"<i>{html.escape(desc)}</i>")
    if note:
        bits.append(f"<span style='color:#a15c00'>Hinweis: {html.escape(note)}</span>")
    return "<li style='margin-bottom:12px'>" + "<br>".join(bits) + "</li>"


def build_mail(hits_fixed, hits_other, hits_aa, health, n_companies, n_ok, n_jobs, new_companies):
    total = len(hits_fixed) + len(hits_other) + len(hits_aa)
    subject = f"Stellen-Scan: {total} neue Stelle{'n' if total != 1 else ''}" if total else \
        "Stellen-Scan: keine neue Stelle"
    parts = ["<div style='font-family:Arial,sans-serif;font-size:14px;line-height:1.4'>"]
    if not total:
        parts.append("<p>In den letzten Tagen wurde keine neue passende Stelle gefunden.</p>")

    def section(title, items):
        if not items:
            return
        parts.append(f"<h3 style='margin:18px 0 8px'>{title}</h3><ul style='padding-left:18px'>")
        for j, sc, note, desc in sorted(items, key=lambda x: -x[1]):
            parts.append(fmt_job(j, sc, note, sc >= 5 and "Senior" not in note, desc))
        parts.append("</ul>")

    section("Feste Firmen", hits_fixed)
    section("Weitere Firmen aus deiner Liste", hits_other)
    section("Neu entdeckt (Arbeitsagentur)", hits_aa)
    parts.append(f"<p style='color:#555'>Gelesen: {n_ok} von {n_companies} Firmen, {n_jobs} Stellen insgesamt "
                 f"durchsucht.</p>")
    if new_companies:
        parts.append("<p style='color:#555'><b>Neu entdeckte Firmen:</b> " +
                     ", ".join(html.escape(c) for c in sorted(new_companies)) + "</p>")
    problems = [h for h in health if h["problem"]]
    if problems:
        parts.append("<p style='color:#555'><b>Nicht oder unvollständig gelesen:</b></p><ul style='color:#555'>")
        for h in problems:
            parts.append(f"<li>{html.escape(h['name'])}: {html.escape(h['problem'])}</li>")
        parts.append("</ul>")
    parts.append("</div>")
    return subject, "".join(parts)


# ---------------------------------------------------------------- Ablauf

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--companies-file")
    ap.add_argument("--only", nargs="*", help="nur diese Firmen (Teilstring)")
    ap.add_argument("--no-aa", action="store_true")
    args = ap.parse_args()

    db = None
    if not args.dry_run or not args.companies_file:
        db = DB(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])

    if args.companies_file:
        companies = json.load(open(args.companies_file))
    else:
        companies = db.get("companies", "active=eq.true&order=priority.asc,name.asc")
    companies = [c for c in companies if c.get("active", True)]
    if args.only:
        companies = [c for c in companies if any(o.lower() in c["name"].lower() for o in args.only)]

    known_urls, known_titles, baselined, crawler_urls = set(), set(), set(), set()
    if db:
        for r in db.get("crawler_jobs", "select=url,company,title_norm"):
            known_urls.add(r["url"])
            crawler_urls.add(r["url"])
            known_titles.add((r["company"].lower(), r["title_norm"]))
        for r in db.get("seen_jobs", "select=url,company,title"):
            known_urls.add(r["url"])
            known_titles.add(((r["company"] or "").lower(), norm_title(r["title"] or "")))
        baselined = {c["name"] for c in companies if c.get("crawler_baseline_at")}
    if args.dry_run:
        baselined = {c["name"] for c in companies}  # im Testlauf so tun, als wäre alles schon bekannt

    # --- Firmen lesen
    results = {}

    def run_http(c):
        return c["name"], fetch_company(c["name"], c["careers_url"], None)

    def needs_browser(u):
        return any(detect(p.strip()) in ("workday", "browser") for p in u.split("|") if p.strip())

    http_cos = [c for c in companies if c.get("careers_url") and not needs_browser(c["careers_url"])]
    br_cos = [c for c in companies if c.get("careers_url") and c not in http_cos]
    t0 = time.time()
    with ThreadPoolExecutor(max_workers=8) as ex:
        for name, res in ex.map(run_http, http_cos):
            results[name] = res
    with ThreadPoolExecutor(max_workers=3) as ex:
        for c, res in zip(br_cos, ex.map(lambda c: fetch_company_isolated(c["name"], c["careers_url"]), br_cos)):
            results[c["name"]] = res
    print(f"Firmen gelesen in {time.time() - t0:.0f}s")

    # --- Arbeitsagentur: Rollen x Umkreis
    aa_jobs, aa_errors = [], []
    if not args.no_aa:
        for role in C.AA_ROLES:
            try:
                aa_jobs += arbeitsagentur_search(role, C.AA_CENTER, C.AA_RADIUS_KM, days=C.AA_DAYS)
            except Exception as e:  # noqa: BLE001
                aa_errors.append(f"{role}: {e}")
            time.sleep(0.5)

    company_names = {c["name"].lower() for c in companies}
    prio = {c["name"]: c.get("priority", 2) for c in companies}
    desc = {c["name"]: (c.get("description") or "") for c in companies}

    # --- Bewerten
    now_iso = datetime.now(timezone.utc).isoformat()
    store_rows, hits_fixed, hits_other, hits_aa, health = [], [], [], [], []
    seen_in_run_titles = set()
    n_jobs = 0
    for c in companies:
        name = c["name"]
        if not c.get("careers_url"):
            health.append({"name": name, "count": 0, "problem": "keine Karriereseite hinterlegt"})
            continue
        jobs, kind, errors = results.get(name, ([], "", ["nicht gelesen"]))
        n_jobs += len(jobs)
        problem = "; ".join(e for e in errors if not e.startswith("INFO"))
        if not jobs and not errors and not any(e.startswith("INFO") for e in errors):
            prev = c.get("crawler_count")
            problem = "0 Stellen erkannt" + (f" (letztes Mal {prev})" if prev else "")
        health.append({"name": name, "count": len(jobs), "kind": kind, "problem": problem})
        is_baselined = name in baselined
        for j in jobs:
            if not j.title or not j.url:
                continue
            tn = norm_title(j.title)
            status, sc, note = classify(j)
            is_new = j.url not in known_urls and (name.lower(), tn) not in known_titles \
                and (name.lower(), tn) not in seen_in_run_titles
            seen_in_run_titles.add((name.lower(), tn))
            age = (TODAY - j.posted).days if j.posted else None
            report = False
            if is_new and status == "passt":
                if not is_baselined:
                    report = age is not None and age <= C.MAX_AGE_DAYS
                else:
                    report = age is None or age <= C.MAX_AGE_NEW_URL_DAYS
                if not report and status == "passt":
                    status = "zu alt"
            if report:
                (hits_fixed if prio.get(name) == 1 else hits_other).append((j, sc, note, ""))
            if j.url in crawler_urls:
                store_rows.append({"url": j.url, "company": name, "title": j.title, "title_norm": tn,
                                   "last_seen": now_iso})
                continue
            known_urls.add(j.url)
            crawler_urls.add(j.url)
            store_rows.append({"url": j.url, "company": name, "title": j.title, "title_norm": tn,
                               "location": j.location[:300], "posted_date": j.posted, "source": j.source,
                               "status": "gemeldet" if report else status, "reported": report,
                               "last_seen": now_iso, **({"first_seen": now_iso} if is_new else {})})

    aa_new_companies = set()
    for j in aa_jobs:
        tn = norm_title(j.title)
        key = (j.company.lower(), tn)
        if j.url in known_urls or key in known_titles or key in seen_in_run_titles:
            continue
        # gleiche Stelle schon über Firmenliste gelesen?
        if any(cn in j.company.lower() or j.company.lower() in cn for cn in company_names if len(cn) > 3) \
                and any(k[1] == tn for k in seen_in_run_titles):
            continue
        seen_in_run_titles.add(key)
        status, sc, note = classify(j)
        age = (TODAY - j.posted).days if j.posted else None
        report = status == "passt" and (age is None or age <= C.MAX_AGE_DAYS)
        if status == "passt" and not report:
            status = "zu alt"
        if report:
            hits_aa.append((j, sc, note, ""))
            if not any(cn in j.company.lower() or j.company.lower() in cn for cn in company_names if len(cn) > 3):
                aa_new_companies.add(j.company)
        known_urls.add(j.url)
        crawler_urls.add(j.url)
        store_rows.append({"url": j.url, "company": j.company, "title": j.title, "title_norm": tn,
                           "location": j.location[:300], "posted_date": j.posted, "source": j.source,
                           "status": "gemeldet" if report else status, "reported": report,
                           "last_seen": now_iso, "first_seen": now_iso})
    if aa_errors:
        health.append({"name": "Arbeitsagentur", "count": len(aa_jobs), "problem": "; ".join(aa_errors[:3])})

    n_ok = sum(1 for h in health if not h["problem"] and h["name"] != "Arbeitsagentur")
    subject, body = build_mail(hits_fixed, hits_other, hits_aa, health, len(companies), n_ok, n_jobs,
                               aa_new_companies)
    print(subject)
    for h in health:
        print(f"  {h['name']:<38} {h.get('kind', ''):<16} {h['count']:>4}  {h['problem']}")

    if args.dry_run:
        out = Path("out")
        out.mkdir(exist_ok=True)
        (out / "mail.html").write_text(body)
        (out / "jobs.json").write_text(json.dumps(store_rows, default=str, ensure_ascii=False, indent=1))
        print("Testlauf: nichts gespeichert, keine Mail. Siehe out/")
        return

    # --- Speichern
    # Zeilen mit und ohne first_seen getrennt, damit first_seen bestehender Stellen nicht überschrieben wird
    # Je nach Feldern getrennt speichern (PostgREST verlangt gleiche Felder je Paket);
    # bekannte Stellen bekommen nur last_seen, Status und first_seen bleiben erhalten.
    groups = {}
    for r in store_rows:
        groups.setdefault(tuple(sorted(r)), {})[r["url"]] = r
    for rows in groups.values():
        db.upsert("crawler_jobs", list(rows.values()), "url")
    reported = [r for r in store_rows if r["reported"]]
    if reported:
        db.insert_ignore("seen_jobs", [{"url": r["url"], "company": r["company"], "title": r["title"],
                                        "location": r["location"], "posted_date": r["posted_date"],
                                        "first_seen": str(TODAY), "reported": True, "status": "gemeldet",
                                        "note": "Crawler"} for r in reported], "url")
    for h in health:
        if h["name"] == "Arbeitsagentur":
            continue
        values = {"crawler_checked_at": now_iso, "crawler_count": h["count"],
                  "crawler_status": h["problem"] or "ok"}
        if not h["problem"]:
            values["last_checked"] = str(TODAY)
            if h["name"] not in baselined:
                values["crawler_baseline_at"] = now_iso
        db.patch("companies", "name=eq." + requests.utils.quote(h["name"], safe=""), values)

    send_mail(subject, body)


if __name__ == "__main__":
    main()
