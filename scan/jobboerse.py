"""Jobbörse der Bundesagentur für Arbeit zentral einlesen: einmal am Tag alle neuen Stellen in Deutschland.

Abfrage je Bundesland ("Hessen (Bundesland)"; die Schnittstelle liefert je Abfrage höchstens 100 Seiten à 100 Stellen),
ohne Zeitarbeit und private Vermittler. Gespeichert wird in postings (Quelle "Arbeitsagentur", ohne Firma-ID), damit
Stadt-Seiten und Auswertungen sie nutzen können. Die Suche je Nutzer (aa_for_profile) bleibt davon unberührt.

Weggelassen: Firmen, deren Karriereseite wir selbst lesen (sonst stünde dieselbe Stelle doppelt da),
Personaldienstleister (config.AGENCY_PATTERN), Filial- und Lagerstellen von Handelsketten, wie beim Lesen der Seiten.

Platz: Kopien aus der Jobbörse, die älter als KEEP_DAYS sind und die kein Nutzer gespeichert hat, löscht
prune_jobboerse() wieder. Die Jobbörse selbst hat sie weiter; Stellen von Karriereseiten bleiben unberührt.

    python jobboerse.py            # neue Stellen seit gestern
    python jobboerse.py --days 7   # einmalig eine Woche nachholen
    python jobboerse.py --dry      # nur zählen, nichts speichern
"""
import argparse
import time

import config as C
import db as D
import saas
from sources import HTTP, TIMEOUT, Job, _clean, parse_date

URL = "https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v6/jobs"
HEADERS = {"X-API-Key": "jobboerse-jobsuche"}
LANDER = ["Baden-Württemberg", "Bayern", "Berlin", "Brandenburg", "Bremen", "Hamburg", "Hessen",
          "Mecklenburg-Vorpommern", "Niedersachsen", "Nordrhein-Westfalen", "Rheinland-Pfalz", "Saarland", "Sachsen",
          "Sachsen-Anhalt", "Schleswig-Holstein", "Thüringen"]
MAX_PAGES = 100   # mehr gibt die Schnittstelle nicht her (Seite 101: HTTP 400)
PAUSE = 0.5       # Sekunden zwischen Abfragen
KEEP_DAYS = 21
MAX_STORED = 200_000  # Bremse: höchstens so viele Kopien aus der Jobbörse (kostenlose Datenbank: 500 MB)


def _get(params: dict) -> dict:
    for attempt in range(3):
        try:
            r = HTTP.get(URL, params=params, headers=HEADERS, timeout=TIMEOUT)
            if r.status_code < 500 and r.status_code != 429:
                return r.json() if r.ok else {}
        except Exception:  # noqa: BLE001
            pass
        time.sleep(5 * (attempt + 1))
    return {}


def _job(s: dict) -> Job:
    locs = s.get("stellenlokationen") or [{}]
    adr = (locs[0] or {}).get("adresse") or {}
    ref = s.get("referenznummer") or s.get("refnr")
    j = Job(_clean(s.get("firma")), _clean(s.get("stellenangebotsTitel") or s.get("titel")),
            f"https://www.arbeitsagentur.de/jobsuche/jobdetail/{ref}",
            _clean(f"{adr.get('plz', '')} {adr.get('ort', '')}"),
            parse_date(s.get("datumErsteVeroeffentlichung") or (s.get("veroeffentlichungszeitraum") or {}).get("von")),
            "Arbeitsagentur")
    if (locs[0] or {}).get("breite") and (locs[0] or {}).get("laenge"):
        j.extra["lat"], j.extra["lon"] = locs[0]["breite"], locs[0]["laenge"]
    ext = (s.get("externeURL") or "").strip()
    if ext.startswith("http"):
        j.extra["externe_url"] = ext
    return j


def fetch(land: str, days: int, extra: dict | None = None) -> tuple[list[Job], int]:
    """Alle Stellen eines Landes (veröffentlicht in den letzten days Tagen) und die Gesamtzahl laut Jobbörse."""
    base = {"wo": f"{land} (Bundesland)", "umkreis": 0, "angebotsart": 1, "size": 100, "zeitarbeit": "false",
            "pav": "false", "veroeffentlichtseit": days, **(extra or {})}
    jobs, total = [], 0
    for page in range(1, MAX_PAGES + 1):
        data = _get({**base, "page": page})
        if page == 1:
            total = int(data.get("maxErgebnisse") or 0)
        batch = data.get("ergebnisliste") or []
        jobs += [_job(s) for s in batch if s.get("refnr") or s.get("referenznummer")]
        time.sleep(PAUSE)
        if len(batch) < 100 or len(jobs) >= total:
            break
    return jobs, total


def fetch_land(land: str, days: int) -> list[Job]:
    jobs, total = fetch(land, days)
    if total > MAX_PAGES * 100:  # zu viele für eine Abfrage: nach Vollzeit und Teilzeit getrennt
        jobs = fetch(land, days, {"arbeitszeit": "vz"})[0] + fetch(land, days, {"arbeitszeit": "tz"})[0]
    print(f"  {land}: {total} neu, {len(jobs)} gelesen")
    return jobs


def wanted(j: Job, read_directly: set) -> bool:
    company = j.company or ""
    if not j.title or not company or C.AGENCY_PATTERN.search(company):
        return False
    if saas.company_key(company) in read_directly:
        return False
    if (C.RETAIL_CHAIN.search(company) or C.RETAIL_CHAIN_EXACT.match(company.strip())) and C.STORE_JOB.search(j.title):
        return False
    return True


def stored_count(d) -> int:
    """Zahl der zentral gespeicherten Kopien aus der Jobbörse."""
    r = D._send("HEAD", f"{d.base}/postings?source=eq.Arbeitsagentur&employer_id=is.null",
                headers=d.h | {"Prefer": "count=exact", "Range": "0-0"}, timeout=60)
    return int((r.headers.get("Content-Range") or "*/0").split("/")[-1] or 0)


def run(days: int = 1, dry: bool = False):
    d = saas.db()
    read_directly = {saas.company_key(e["name"]) for e in d.get("employers", "select=name&careers_url=not.is.null")
                     if e.get("name")}
    read_directly.discard("")
    seen, rows, skipped = set(), [], 0
    for land in LANDER:
        for j in fetch_land(land, days):
            if j.url in seen:
                continue
            seen.add(j.url)
            if not wanted(j, read_directly):
                skipped += 1
                continue
            rows.append(saas.posting_row(j, None))
    print(f"Jobbörse: {len(seen)} Stellen gelesen, {skipped} weggelassen (eigene Karriereseite gelesen, "
          f"Personaldienstleister, Filialjobs), {len(rows)} zu speichern")
    if dry:
        return
    stored = stored_count(d)
    if stored + len(rows) > MAX_STORED:
        rows = rows[:max(0, MAX_STORED - stored)]
        print(f"Bremse: schon {stored} Kopien gespeichert, nur {len(rows)} neue (Grenze {MAX_STORED})")
    for i in range(0, len(rows), 2000):
        saas.store_postings(d, rows[i:i + 2000])
    try:
        gone = d.rpc("prune_jobboerse", {"keep_days": KEEP_DAYS})
        print(f"Gespeichert. Alte Kopien aus der Jobbörse gelöscht: {gone}")
    except RuntimeError as e:
        print(f"Gespeichert. Aufräumen alter Kopien nicht möglich: {str(e)[:120]}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=1)
    ap.add_argument("--dry", action="store_true")
    a = ap.parse_args()
    run(a.days, a.dry)
