"""Leser für die verschiedenen Karriereportale.

Jeder Leser gibt eine Liste von Job-Objekten zurück. Die Art des Portals wird
aus der careers_url in der Supabase-Tabelle companies erkannt.
"""
from __future__ import annotations

import json
import re
import time
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from urllib.parse import parse_qs, unquote, urljoin, urlparse, urlencode

import requests
from bs4 import BeautifulSoup

UA = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0 Safari/537.36"
)
HTTP = requests.Session()
HTTP.headers.update({"User-Agent": UA, "Accept-Language": "de-DE,de;q=0.9,en;q=0.8"})
TIMEOUT = 40


@dataclass
class Job:
    company: str
    title: str
    url: str
    location: str = ""
    posted: date | None = None
    source: str = ""
    extra: dict = field(default_factory=dict)


class SourceError(Exception):
    pass


# ---------------------------------------------------------------- helpers

def _get(url, **kw):
    for attempt in range(3):
        try:
            r = HTTP.get(url, timeout=TIMEOUT, **kw)
        except requests.RequestException as e:
            if attempt < 2:
                time.sleep(5 * (attempt + 1))
                continue
            raise SourceError(f"Verbindungsfehler: {str(e)[:100]}")
        if r.status_code == 429 and attempt < 2:
            time.sleep(5 * (attempt + 1))
            continue
        if r.status_code >= 400:
            raise SourceError(f"HTTP {r.status_code} bei {url[:80]}")
        return r
    raise SourceError(f"HTTP 429 bei {url[:80]}")


def parse_date(value) -> date | None:
    """ISO-Zeitstempel, Millisekunden, 'Dec 3, 2026', '03.12.2026' -> date."""
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        ts = value / 1000 if value > 1e11 else value
        return datetime.fromtimestamp(ts, tz=timezone.utc).date()
    s = str(value).strip()
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})", s)
    if m:
        return date(int(m[1]), int(m[2]), int(m[3]))
    m = re.match(r"(\d{1,2})\.(\d{1,2})\.(\d{4})", s)
    if m:
        return date(int(m[3]), int(m[2]), int(m[1]))
    for fmt in ("%b %d, %Y", "%d %b %Y", "%B %d, %Y", "%d.%m.%y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            pass
    de_months = {"jan": 1, "feb": 2, "mär": 3, "mar": 3, "apr": 4, "mai": 5, "jun": 6, "jul": 7,
                 "aug": 8, "sep": 9, "okt": 10, "nov": 11, "dez": 12}
    m = re.match(r"(\d{1,2})\.?\s*([A-Za-zä]{3})[a-zä]*\.?\s*(\d{4})", s)
    if m and m[2].lower() in de_months:
        return date(int(m[3]), de_months[m[2].lower()], int(m[1]))
    return parse_relative(s)


def parse_relative(s: str) -> date | None:
    """'Heute ausgeschrieben', 'Posted 3 Days Ago', 'Vor 30+ Tagen'."""
    t = s.lower()
    today = date.today()
    if "heute" in t or "today" in t:
        return today
    if "gestern" in t or "yesterday" in t:
        return today - timedelta(days=1)
    m = re.search(r"(\d+)\+?\s*(tag|day)", t)
    if m:
        return today - timedelta(days=int(m[1]) + (1 if "+" in t or "mehr" in t else 0))
    m = re.search(r"(\d+)\+?\s*(woche|week)", t)
    if m:
        return today - timedelta(weeks=int(m[1]))
    m = re.search(r"(\d+)\+?\s*(monat|month)", t)
    if m:
        return today - timedelta(days=30 * int(m[1]))
    return None


def _clean(s) -> str:
    return re.sub(r"\s+", " ", str(s or "")).strip()


# ---------------------------------------------------------------- ATS APIs

def greenhouse(company, url):
    m = re.search(r"boards(?:-api)?\.greenhouse\.io/(?:v1/boards/)?([^/?#]+)", url) or \
        re.search(r"job-boards(?:\.eu)?\.greenhouse\.io/([^/?#]+)", url)
    if not m:
        raise SourceError("Greenhouse-Board nicht erkannt")
    board = m[1]
    data = _get(f"https://boards-api.greenhouse.io/v1/boards/{board}/jobs").json()
    out = []
    for j in data.get("jobs", []):
        out.append(Job(company, _clean(j.get("title")), j.get("absolute_url"),
                       _clean((j.get("location") or {}).get("name")),
                       parse_date(j.get("first_published") or j.get("updated_at")), "Greenhouse"))
    return out


def personio(company, url):
    host = urlparse(url if "://" in url else "https://" + url).netloc
    try:
        r = _get(f"https://{host}/xml?language=de")
    except SourceError:
        alt = host.replace(".personio.de", ".personio.com") if host.endswith(".de") else \
            host.replace(".personio.com", ".personio.de")
        r = _get(f"https://{alt}/xml?language=de")
        host = alt
    soup = BeautifulSoup(r.content, "xml")
    out = []
    for p in soup.find_all("position"):
        pid = p.find("id").text if p.find("id") else ""
        offices = [o.text for o in p.find_all("office")]
        out.append(Job(company, _clean(p.find("name").text if p.find("name") else ""),
                       f"https://{host}/job/{pid}", ", ".join(offices),
                       parse_date(p.find("createdAt").text if p.find("createdAt") else None), "Personio"))
    return out


def recruitee(company, url):
    host = urlparse(url).netloc
    data = _get(f"https://{host}/api/offers/").json()
    out = []
    for o in data.get("offers", []):
        loc = o.get("location") or ", ".join(filter(None, [o.get("city"), o.get("country")]))
        out.append(Job(company, _clean(o.get("title")), o.get("careers_url") or o.get("url"),
                       _clean(loc), parse_date(o.get("published_at") or o.get("created_at")), "Recruitee"))
    return out


def lever(company, url):
    m = re.search(r"lever\.co/(?:v0/postings/)?([^/?#]+)", url)
    if not m:
        raise SourceError("Lever-Firma nicht erkannt")
    slug = m[1]
    for base in ("https://api.lever.co", "https://api.eu.lever.co"):
        try:
            data = _get(f"{base}/v0/postings/{slug}?mode=json").json()
            if data:
                break
        except SourceError:
            data = []
    out = []
    for j in data or []:
        cat = j.get("categories") or {}
        out.append(Job(company, _clean(j.get("text")), j.get("hostedUrl"),
                       _clean(cat.get("location") or ", ".join(cat.get("allLocations") or [])),
                       parse_date(j.get("createdAt")), "Lever"))
    return out


def ashby(company, url):
    m = re.search(r"ashbyhq\.com/(?:posting-api/job-board/)?([^/?#]+)", url)
    if not m:
        raise SourceError("Ashby-Board nicht erkannt")
    data = _get(f"https://api.ashbyhq.com/posting-api/job-board/{m[1]}").json()
    out = []
    for j in data.get("jobs", []):
        locs = [j.get("location") or ""] + [s.get("location", "") for s in j.get("secondaryLocations") or []]
        out.append(Job(company, _clean(j.get("title")), j.get("jobUrl"), _clean(", ".join(filter(None, locs))),
                       parse_date(j.get("publishedAt")), "Ashby"))
    return out


def smartrecruiters(company, url):
    m = re.search(r"smartrecruiters\.com/(?:v1/companies/)?([^/?#]+)", url)
    slug = m[1]
    out, offset = [], 0
    while True:
        data = _get(f"https://api.smartrecruiters.com/v1/companies/{slug}/postings?limit=100&offset={offset}").json()
        for j in data.get("content", []):
            loc = j.get("location") or {}
            out.append(Job(company, _clean(j.get("name")),
                           f"https://jobs.smartrecruiters.com/{slug}/{j.get('id')}",
                           _clean(", ".join(filter(None, [loc.get("city"), loc.get("country")]))),
                           parse_date(j.get("releasedDate")), "SmartRecruiters"))
        offset += 100
        if offset >= data.get("totalFound", 0) or offset > 2000:
            break
    return out


def _sf_place(href: str) -> str:
    """Ort aus der Stellenadresse, wenn die Kachel keinen zeigt: /job/München-Area-Sales-Manager-80997/123/
    -> "München, 80997" (erstes Wort und Postleitzahl am Ende)."""
    m = re.search(r"/job/([^/]+)/\d+/?$", unquote(urlparse(href).path))
    if not m:
        return ""
    seg = m.group(1)
    plz = re.search(r"-(\d{4,5})$", seg)
    return ", ".join(filter(None, [seg.split("-")[0], plz.group(1) if plz else None]))


def successfactors(company, url):
    """SAP SuccessFactors Karriereseiten (jobs.hensoldt.net, jobs.knds.de, ...)."""
    parsed = urlparse(url)
    base = f"{parsed.scheme}://{parsed.netloc}"
    params = parse_qs(parsed.query)
    params.setdefault("sortColumn", ["referencedate"])
    params.setdefault("sortDirection", ["desc"])
    params.setdefault("q", [""])
    out, seen, start = [], set(), 0
    while start < 1000:
        params["startrow"] = [str(start)]
        r = _get(f"{base}/search/?{urlencode(params, doseq=True)}")
        soup = BeautifulSoup(r.text, "lxml")
        found = 0
        # Variante 1: Tabelle
        for row in soup.select("tr.data-row"):
            a = row.select_one("a.jobTitle-link")
            if not a:
                continue
            href = urljoin(base, a["href"])
            if href in seen:
                continue
            seen.add(href)
            found += 1
            loc = row.select_one(".jobLocation")
            dt = row.select_one(".jobDate")
            out.append(Job(company, _clean(a.get_text()), href, _clean(loc.get_text() if loc else ""),
                           parse_date(_clean(dt.get_text()) if dt else None), "SuccessFactors"))
        # Variante 2: Kacheln
        for tile in soup.select("li.job-tile"):
            a = tile.select_one("a.jobTitle-link")
            if not a:
                continue
            href = urljoin(base, tile.get("data-url") or a["href"])
            if href in seen:
                continue
            seen.add(href)
            found += 1
            loc = tile.select_one("[id$='desktop-section-multilocation-value'], [id$='desktop-section-location-value']")
            dt = tile.select_one("[id$='desktop-section-date-value']")
            out.append(Job(company, _clean(a.get_text()), href, _clean(loc.get_text() if loc else "") or _sf_place(href),
                           parse_date(_clean(dt.get_text()) if dt else None), "SuccessFactors"))
        if found == 0:
            break
        start += 25
        time.sleep(0.5)
    if not out and start == 0:
        raise SourceError("SuccessFactors: keine Stellen im HTML gefunden")
    return out


def arbeitsagentur_search(was, wo, umkreis=10, days=None, size=100, extra=None):
    """Offene Schnittstelle der Jobsuche der Bundesagentur für Arbeit."""
    params = {"was": was, "wo": wo, "umkreis": umkreis, "angebotsart": 1, "size": size, "page": 1,
              "zeitarbeit": "false", "pav": "false"}
    if days:
        params["veroeffentlichtseit"] = days
    params.update(extra or {})
    r = HTTP.get("https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v6/jobs",
                 params=params, headers={"X-API-Key": "jobboerse-jobsuche"}, timeout=TIMEOUT)
    if r.status_code >= 400:
        raise SourceError(f"Arbeitsagentur HTTP {r.status_code}")
    data = r.json()
    out = []
    for s in data.get("ergebnisliste") or []:
        locs = s.get("stellenlokationen") or [{}]
        adr = (locs[0] or {}).get("adresse") or {}
        ref = s.get("referenznummer") or s.get("refnr")
        job = Job(_clean(s.get("firma")), _clean(s.get("stellenangebotsTitel") or s.get("titel")),
                  f"https://www.arbeitsagentur.de/jobsuche/jobdetail/{ref}",
                  _clean(f"{adr.get('plz', '')} {adr.get('ort', '')}"),
                  parse_date(s.get("datumErsteVeroeffentlichung")
                             or (s.get("veroeffentlichungszeitraum") or {}).get("von")),
                  "Arbeitsagentur")
        job.extra["entfernung"] = s.get("entfernung")
        if (locs[0] or {}).get("breite") and (locs[0] or {}).get("laenge"):  # Koordinaten des Arbeitsorts, für die Karte
            job.extra["lat"], job.extra["lon"] = locs[0]["breite"], locs[0]["laenge"]
        ext = (s.get("externeURL") or "").strip()
        if ext.startswith("http"):
            job.extra["externe_url"] = ext  # Anzeige außerhalb der Jobbörse (Firma, Bewerberportal oder Jobportal)
        out.append(job)
    return out


def arbeitsagentur_company(company, url):
    q = parse_qs(urlparse(url).query)
    was = (q.get("was") or [company])[0]
    wo = (q.get("wo") or ["München"])[0]
    umkreis = int((q.get("umkreis") or [10])[0])
    jobs = arbeitsagentur_search(was, wo, umkreis)
    first = re.compile(r"\b" + re.escape(was.split()[0].lower()) + r"\b")  # ganzes Wort: "ams" nicht in "Hamster"
    out = []
    for j in jobs:
        if first.search(j.company.lower()):
            j.extra["firma_aa"] = j.company
            j.company = company
            out.append(j)
    return out


# ---------------------------------------------------------------- Anzeigentext

TEXT_MAX = 5000  # Zeichen je Anzeige; genug für Aufgaben und Anforderungen, Firmenvorstellung und Benefits fallen weg


def _ld_description(soup) -> str:
    for s in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(s.string or "")
        except ValueError:
            continue
        items = data if isinstance(data, list) else data.get("@graph", [data]) if isinstance(data, dict) else []
        for it in items:
            if isinstance(it, dict) and it.get("@type") == "JobPosting" and it.get("description"):
                return BeautifulSoup(it["description"], "lxml").get_text(" ", strip=True)
    return ""


def fetch_text(url: str) -> str:
    """Text einer einzelnen Anzeige, ohne Browser. Zuerst die strukturierte Beschreibung (JSON-LD JobPosting, die
    liefern Jobbörse, Workday, softgarden, Personio, Recruitee …), sonst der Seitentext ohne Menüs. Leer, wenn die
    Seite nichts hergibt (nur per JavaScript geladen)."""
    r = HTTP.get(url, timeout=15)
    if r.status_code >= 400:
        return ""
    soup = BeautifulSoup(r.content, "lxml")  # aus den Bytes: so gilt die Zeichenkodierung der Seite
    text = _ld_description(soup)
    if not text:
        for t in soup(["script", "style", "nav", "header", "footer", "noscript", "form", "svg"]):
            t.decompose()
        box = soup.find(attrs={"itemprop": "description"}) or soup.find("main") or soup.find("article") or soup.body
        text = box.get_text(" ", strip=True) if box else ""
    text = _clean(text)
    return text[:TEXT_MAX] if len(text) >= 300 else ""


# ---------------------------------------------------------------- Browser

class Browser:
    """Ein echter Chromium ohne Bildschirm, für Seiten, die per JavaScript laden."""

    def __init__(self):
        self._pw = None
        self._browser = None

    def page(self):
        if self._browser is None:
            from playwright.sync_api import sync_playwright
            self._pw = sync_playwright().start()
            self._browser = self._pw.chromium.launch()
        ctx = self._browser.new_context(locale="de-DE", user_agent=UA, viewport={"width": 1400, "height": 1000})
        page = ctx.new_page()
        page.set_default_timeout(20000)
        return page

    def close(self):
        if self._browser:
            self._browser.close()
            self._pw.stop()


COOKIE_BUTTONS = [
    "Alle akzeptieren", "Alles akzeptieren", "Akzeptieren", "Alle Cookies akzeptieren", "Zustimmen",
    "Accept all", "Accept All", "Accept", "I agree", "Einverstanden", "OK", "Nur notwendige", "Ablehnen",
    "Alle ablehnen", "Reject all",
]


def _accept_cookies(page):
    for label in COOKIE_BUTTONS:
        try:
            btn = page.get_by_role("button", name=label, exact=True)
            if btn.count() and btn.first.is_visible():
                btn.first.click(timeout=2000)
                page.wait_for_timeout(800)
                return
        except Exception:
            pass


def workday(company, url, browser: Browser):
    """Workday (Airbus, ArianeGroup): Seite im Browser öffnen, dann die interne Such-API derselben Seite nutzen."""
    parsed = urlparse(url.split(" ")[0])
    parts = [p for p in parsed.path.split("/") if p]
    if parts and re.fullmatch(r"[a-z]{2}-[A-Z]{2}", parts[0]):
        lang, site = parts[0], parts[1]
    else:
        lang, site = "de-DE", parts[0]
    tenant = parsed.netloc.split(".")[0]
    q = parse_qs(parsed.query)
    facets = {k: v for k, v in q.items() if k not in ("q",)}
    search = ""
    m = re.search(r'Suche "([^"]+)"', url)
    if m:
        search = m[1]
    page = browser.page()
    try:
        page.goto(f"{parsed.scheme}://{parsed.netloc}/{lang}/{site}", timeout=60000)
        page.wait_for_timeout(3000)
        api = f"/wday/cxs/{tenant}/{site}/jobs"
        out, offset, total = [], 0, None
        if not facets:  # große Portale (z. B. Airbus weltweit): nur Stellen in Deutschland abfragen
            res = page.evaluate(
                """async ([api]) => {
                    const r = await fetch(api, {method: 'POST', headers: {'Content-Type': 'application/json',
                      'Accept': 'application/json'}, body: JSON.stringify({appliedFacets: {}, limit: 1, offset: 0, searchText: ''})});
                    return {status: r.status, body: await r.text()};
                }""", [api])
            if res["status"] == 200:
                first = json.loads(res["body"])
                if first.get("total", 0) > 300:
                    germany = _workday_country(first.get("facets") or [])
                    if germany:
                        facets = {germany[0]: [germany[1]]}
        while True:
            payload = {"appliedFacets": facets, "limit": 20, "offset": offset, "searchText": search}
            res = page.evaluate(
                """async ([api, payload]) => {
                    const r = await fetch(api, {method: 'POST', headers: {'Content-Type': 'application/json',
                      'Accept': 'application/json'}, body: JSON.stringify(payload)});
                    return {status: r.status, body: await r.text()};
                }""",
                [api, payload],
            )
            if res["status"] != 200:
                raise SourceError(f"Workday HTTP {res['status']}")
            data = json.loads(res["body"])
            if total is None:
                total = data.get("total", 0)
            for j in data.get("jobPostings", []):
                out.append(Job(company, _clean(j.get("title")),
                               f"{parsed.scheme}://{parsed.netloc}/{lang}/{site}{j.get('externalPath')}",
                               _clean(j.get("locationsText")), parse_relative(j.get("postedOn") or ""),
                               "Workday", {"postedOn": j.get("postedOn")}))
            offset += 20
            if offset >= total or offset >= 1500:
                break
            page.wait_for_timeout(400)
        return out
    finally:
        page.context.close()


def _workday_country(facets: list, parent: str | None = None):
    """(facetParameter, id) des Werts "Germany"/"Deutschland" in den Filtern eines Workday-Portals."""
    for f in facets:
        param = f.get("facetParameter") or parent
        for v in f.get("values") or []:
            if "values" in v:  # verschachtelte Filtergruppe
                hit = _workday_country([v], param)
                if hit:
                    return hit
            elif re.fullmatch(r"(germany|deutschland)", (v.get("descriptor") or "").strip(), re.I) and v.get("id"):
                return param, v["id"]
    return None


JOB_TEXT = re.compile(r"\((m|w|d|f|x|gn|all genders?)\s*[/|,]\s*(m|w|d|f|x)[^)]*\)|\bm/w/d\b|\bw/m/d\b|"
                      r"\bm/f/d\b|\bf/m/d\b|\bd/m/w\b|\bm/w/x\b|all genders|\(gn\*?\)", re.I)
JOB_HREF = re.compile(r"/(job|jobs|stelle|stellen|stellenangebot|stellenangebote|position|positions|vacanc|"
                      r"karriere|career|careers|offer|ausschreibung|jobdetail|companies/[^/]+/\d+)", re.I)
TITLE_WORDS = re.compile(r"ingenieur|engineer|konstrukt|entwickl|manager|techniker|specialist|spezialist|"
                         r"mitarbeiter|referent|developer|scientist|analyst|designer|leiter|lead|head|"
                         r"student|praktik|intern|assistent|berater|expert|architekt", re.I)


def _load(page, url):
    resp = page.goto(url, timeout=60000, wait_until="domcontentloaded")
    if resp and resp.status >= 400:
        raise SourceError(f"HTTP {resp.status}")
    try:
        page.wait_for_load_state("networkidle", timeout=15000)
    except Exception:
        pass
    _accept_cookies(page)
    for _ in range(4):
        page.mouse.wheel(0, 4000)
        page.wait_for_timeout(700)
    # "Mehr laden"-Knöpfe ein paar Mal drücken
    for _ in range(6):
        clicked = False
        for label in ("Mehr laden", "Mehr anzeigen", "Weitere Stellen", "Weitere Jobs", "Load more", "Show more",
                      "Alle anzeigen"):
            try:
                b = page.get_by_role("button", name=re.compile(label, re.I))
                if b.count() and b.first.is_visible():
                    b.first.click(timeout=2000)
                    page.wait_for_timeout(1500)
                    clicked = True
                    break
            except Exception:
                pass
        if not clicked:
            break


LABEL_LINE = re.compile(r"^(job|jobs|stelle|neu|new|top|featured|apply|bewerben|details?)$", re.I)
LISTING_LINK = re.compile(r"jobsuche|stellenangebote|offene stellen|offene positionen|open positions|"
                          r"current openings|alle jobs|all jobs|jobs anzeigen|zu den jobs|zu den stellen|"
                          r"^jobs$|^karriere$|^careers?$", re.I)


def _extract(page, company, url):
    jobs = {}
    # JSON-LD JobPosting
    ld = page.evaluate("() => {var o='';var e=document.querySelectorAll('script[type=\"application/ld+json\"]');"
                       "for(var i=0;i<e.length;i++){o+=e[i].textContent+'\\u0002'};return o}") or ""
    for raw in [x for x in ld.split("\u0002") if x.strip()]:
        try:
            data = json.loads(raw)
        except Exception:
            continue
        items = data if isinstance(data, list) else data.get("@graph", [data]) if isinstance(data, dict) else []
        for it in items:
            if isinstance(it, dict) and it.get("@type") == "JobPosting":
                loc = it.get("jobLocation") or {}
                if isinstance(loc, list):
                    loc = loc[0] if loc else {}
                adr = (loc.get("address") or {}) if isinstance(loc, dict) else {}
                u = it.get("url") or page.url
                if not isinstance(u, str):
                    u = page.url
                jobs[u] = Job(company, _clean(it.get("title")), u,
                              _clean(adr.get("addressLocality") if isinstance(adr, dict) else ""),
                              parse_date(it.get("datePosted")), "Browser (JSON-LD)")
    nav_links = []
    for fr in page.frames:
        try:
            # Als ein String zurückgeben: manche Seiten (z. B. mit prototype.js) verbiegen Arrays
            raw = fr.evaluate(
                "() => {var o='';var e=document.querySelectorAll('a[href]');"
                "for(var i=0;i<e.length && i<3000;i++){var c=e[i].closest('li,tr,article');"
                "o+=String(e[i].href||'')+'\\u0001'+String(e[i].innerText||e[i].textContent||'').trim()+'\\u0001'+"
                "(c?String(c.innerText||''):'')+'\\u0002';}return o}") or ""
        except Exception:
            continue
        links = [x.split("\u0001") for x in raw.split("\u0002") if x.count("\u0001") == 2]
        for href, text, ctx in links:
            lines = [ln.strip() for ln in (text or "").split("\n") if ln.strip()]
            while lines and (LABEL_LINE.match(lines[0]) or len(lines[0]) < 4):
                lines = lines[1:]
            title_line = next((ln for ln in lines if JOB_TEXT.search(ln)), lines[0] if lines else "")
            text = _clean(title_line)
            if href.lower().endswith(".pdf") and re.search(r"stellenbeschreibung|job description|pdf|download", text, re.I):
                fn = urlparse(href).path.split("/")[-1]
                m = re.search(r"(?:^|_)([^_]+?)[-_]([mwdf])-([mwdf])-([mwdf])(?:[-_.]|$)", fn, re.I)
                if m:
                    text = f"{m[1].replace('-', ' ')} ({m[2]}/{m[3]}/{m[4]})"
            if href.startswith("http") and (LISTING_LINK.search(text) or re.search(r"jobportal|stellenportal|jobbörse", text, re.I)) \
                    and (_site(urlparse(href).netloc) == _site(urlparse(url).netloc) or ATS_HOST.search(urlparse(href).netloc)):
                nav_links.append(href)
            if not href.startswith("http") or len(text) < 6 or len(text) > 160:
                continue
            if href.split("#")[0].rstrip("/") == url.split("#")[0].rstrip("/"):
                continue
            is_job = bool(JOB_TEXT.search(text)) or (bool(JOB_HREF.search(urlparse(href).path))
                                                     and bool(TITLE_WORDS.search(text)))
            if not is_job or href in jobs:
                continue
            loc_line = ""
            rest = [ln for ln in lines if ln != title_line]
            if rest and len(rest[0]) < 80:
                loc_line = re.split(r"Angestellte|Werkstudent|Praktikum|Freelance|Teilzeit|Vollzeit", rest[0])[0]
            ctx = _clean(ctx)[:400]
            dm = re.search(r"\d{1,2}\.\d{1,2}\.\d{4}|\d{4}-\d{2}-\d{2}", ctx)
            jobs[href] = Job(company, text, href, _clean(loc_line), parse_date(dm[0]) if dm else None, "Browser",
                             {"context": ctx})
    return jobs, nav_links


# Bewerberportale, deren Stellenliste wir direkt (ohne Umweg über die Karriereseite) lesen können
PORTAL_HOST = re.compile(r"myworkdayjobs\.com|greenhouse\.io|\.jobs\.personio\.|recruitee\.com|lever\.co|"
                         r"ashbyhq\.com|smartrecruiters\.com", re.I)
# Weitere Bewerbersysteme: werden im Browser gelesen, sind aber die eigentliche Stellenliste
ATS_HOST = re.compile(r"softgarden\.(io|de)|join\.com|successfactors|rexx-systems\.com|onlyfy|prescreen|d\.vinci|"
                      r"dvinci|concludis|umantis|haufe|talention|coveto|kenjo|factorial|jobbase|hr4you|perbit|"
                      r"teamtailor|jobboerse\.|stellenboerse\.|karriere\.|jobs\.|careers\.", re.I)
FEW_JOBS = 10   # weniger Treffer auf einer Karriereseite: nach einer eigentlichen Stellenliste suchen


def _site(host: str) -> str:
    return ".".join(host.lower().split(".")[-2:])


def generic_browser(company, url, browser: Browser):
    """Beliebige Karriereseite im echten Browser öffnen und Stellenlinks erkennen.
    Stehen dort kaum Stellen, folgt sie einmal einem Link wie 'Stellenangebote' oder 'Zum Jobportal' (auch auf eine
    Subdomain oder ein Bewerbersystem) und nimmt die Seite mit mehr Stellen.
    Gibt (Stellen, URL der gelesenen Liste, Link auf ein direkt lesbares Bewerberportal oder None) zurück."""
    page = browser.page()
    try:
        _load(page, url)
        jobs, nav = _extract(page, company, url)
        portal = _portal_link(page)
        final = url
        here = page.url.split("#")[0].rstrip("/")
        nav = [n for n in nav if n.split("#")[0].rstrip("/") != here]
        if len(jobs) < FEW_JOBS and nav and not portal:
            target = nav[0]
            try:
                _load(page, target)
                more, _ = _extract(page, company, target)
                portal = _portal_link(page)
                if len(more) > len(jobs):
                    jobs, final = more, page.url
            except Exception:  # noqa: BLE001
                pass
        if not jobs and not portal:
            body = page.evaluate("() => document.body ? document.body.innerText : ''") or ""
            if NO_JOBS.search(body):
                raise NoOpenings("Seite meldet keine offenen Stellen")
        return list(jobs.values()), final, portal
    finally:
        page.context.close()


def _portal_link(page) -> str | None:
    """Link auf ein direkt lesbares Bewerberportal (z. B. Workday), bevorzugt mit Text wie 'Stellenangebote'."""
    try:
        raw = page.evaluate("() => {var o='';var e=document.querySelectorAll('a[href]');"
                            "for(var i=0;i<e.length && i<3000;i++){o+=String(e[i].href||'')+'\\u0001'+"
                            "String(e[i].innerText||'').trim()+'\\u0002';}return o}") or ""
    except Exception:  # noqa: BLE001
        return None
    best, best_score = None, 0
    for item in raw.split("\u0002"):
        if "\u0001" not in item:
            continue
        href, text = item.split("\u0001", 1)
        if not href.startswith("http") or not PORTAL_HOST.search(urlparse(href).netloc + urlparse(href).path):
            continue
        score = 1 + (2 if LISTING_LINK.search(text) or re.search(r"stellen|jobs|portal|karriere|career", text, re.I) else 0)
        if "myworkdayjobs" in href:  # Link auf eine einzelne Stelle: auf die Stellenliste des Portals kürzen
            href = re.sub(r"/job/.*$", "", href.split("?")[0])
        if score > best_score:
            best, best_score = href.split("#")[0], score
    return best


NO_JOBS = re.compile(r"keine offenen stellen|aktuell keine (offenen )?stellen|derzeit keine (offenen )?stellen|"
                     r"no open positions|no current openings|no open roles|no jobs found|keine stellenangebote", re.I)


class NoOpenings(Exception):
    pass


# ---------------------------------------------------------------- Zuordnung

def detect(url: str) -> str:
    u = url.lower().strip()
    if u.endswith("#browser"):
        return "browser"
    if "arbeitsagentur.de" in u:
        return "arbeitsagentur"
    if "greenhouse.io" in u:
        return "greenhouse"
    if ".jobs.personio." in u:
        return "personio"
    if "recruitee.com" in u:
        return "recruitee"
    if "lever.co" in u:
        return "lever"
    if "ashbyhq.com" in u:
        return "ashby"
    if "smartrecruiters.com" in u:
        return "smartrecruiters"
    if "myworkdayjobs.com" in u:
        return "workday"
    if "/search/?" in u and ("locationsearch" in u or "q=" in u):
        return "successfactors"
    return "browser"


SF_SIGNS = re.compile(r"jobTitle-link|rmkcdn\.successfactors|career_ns=", re.I)
_sniffed: dict[str, str | None] = {}


def sniff(url: str) -> str | None:
    """Bewerbersystem an der Seite selbst erkennen, wenn die Adresse es nicht verrät (eigene Domain mit SAP
    SuccessFactors wie careers.knorr-bremse.com oder jobs.hensoldt.net/go/...). Ein Abruf je Host und Lauf."""
    host = urlparse(url).netloc.lower()
    if host in _sniffed:
        return _sniffed[host]
    kind = None
    try:
        r = HTTP.get(url, timeout=20)
        if r.ok and SF_SIGNS.search(r.text):
            kind = "successfactors"
    except requests.RequestException:
        pass
    _sniffed[host] = kind
    return kind


def _worker(company, careers_url, q):
    b = Browser()
    try:
        q.put(fetch_company(company, careers_url, b))
    except Exception as e:  # noqa: BLE001
        q.put(([], "browser", [f"Fehler: {str(e)[:150]}"]))
    finally:
        try:
            b.close()
        except Exception:
            pass


def fetch_company_isolated(company: str, careers_url: str, timeout: int = 150):
    """Browser-Firmen in eigenem Prozess lesen, damit eine hängende Seite den Lauf nicht blockiert."""
    import multiprocessing as mp
    ctx = mp.get_context("spawn")
    q = ctx.Queue()
    p = ctx.Process(target=_worker, args=(company, careers_url, q), daemon=True)
    p.start()
    try:
        res = q.get(timeout=timeout)
    except Exception:
        res = ([], "browser", [f"Zeitlimit {timeout}s überschritten"])
    p.join(5)
    if p.is_alive():
        p.kill()
    return res


def _read(kind: str, company: str, url: str, browser: Browser):
    if kind == "greenhouse":
        return greenhouse(company, url)
    if kind == "personio":
        return personio(company, url)
    if kind == "recruitee":
        return recruitee(company, url)
    if kind == "lever":
        return lever(company, url)
    if kind == "ashby":
        return ashby(company, url)
    if kind == "smartrecruiters":
        return smartrecruiters(company, url)
    if kind == "workday":
        return workday(company, url, browser)
    raise SourceError(f"unbekannte Art {kind}")


def fetch_company(company: str, careers_url: str, browser: Browser):
    """Alle Stellen einer Firma lesen. careers_url darf mehrere URLs mit ' | ' enthalten.
    Liegt die eigentliche Stellenliste woanders (z. B. Workday hinter der Karriereseite), steht in errors
    "INFO: Stellenportal <url>"; der Aufrufer kann den Link dann ersetzen."""
    all_jobs, kinds, errors = [], [], []
    for url in [u.strip() for u in careers_url.split("|") if u.strip()]:
        url = url.split(" (")[0].strip() if "myworkdayjobs" not in url else url
        kind = detect(url)
        forced = url.endswith("#browser")
        url = re.sub(r"\s*#browser$", "", url)
        if kind == "browser" and not forced and sniff(url) == "successfactors":
            p = urlparse(url)
            kind, url = "successfactors", f"{p.scheme}://{p.netloc}/search/?q=&locationsearch="
        kinds.append(kind)
        try:
            if kind in ("greenhouse", "personio", "recruitee", "lever", "ashby", "smartrecruiters", "workday"):
                jobs = _read(kind, company, url, browser)
            elif kind == "successfactors":
                try:
                    jobs = successfactors(company, url)
                except SourceError as e:
                    if "keine Stellen im HTML" not in str(e):
                        raise
                    # Seite lädt per JavaScript: im echten Browser öffnen
                    if browser is None:
                        jobs, _, errs = fetch_company_isolated(company, url + " #browser")
                        kinds[-1] = "successfactors>browser"
                        errors.extend(errs)
                    else:
                        jobs = generic_browser(company, url.replace(" #browser", ""), browser)[0]
            elif kind == "arbeitsagentur":
                jobs = arbeitsagentur_company(company, url)
            else:
                jobs, final, portal = generic_browser(company, url, browser)
                if portal:
                    pk = detect(portal)
                    try:
                        more = _read(pk, company, portal, browser)
                        if len(more) > len(jobs):
                            jobs, final, kinds[-1] = more, portal, f"browser>{pk}"
                    except Exception as e:  # noqa: BLE001
                        errors.append(f"INFO: Portal {portal} nicht lesbar: {str(e)[:100]}")
                if final.split("#")[0].rstrip("/") != url.split("#")[0].rstrip("/"):
                    errors.append(f"INFO: Stellenportal {final}")
            all_jobs.extend(jobs)
        except NoOpenings as e:
            errors.append(f"INFO: {e}")
        except Exception as e:  # noqa: BLE001
            errors.append(f"{kind}: {str(e)[:150]}")
    return all_jobs, "+".join(kinds), errors
