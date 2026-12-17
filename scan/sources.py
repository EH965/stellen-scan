"""Leser für die verschiedenen Karriereportale.

Jeder Leser gibt eine Liste von Job-Objekten zurück. Die Art des Portals wird
aus der careers_url in der Supabase-Tabelle companies erkannt.
"""
from __future__ import annotations

import html
import json
import re
import threading
import os
import time
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from urllib.parse import parse_qs, unquote, urljoin, urlparse, urlencode

import requests
from bs4 import BeautifulSoup

import portal_api as PA

UA = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0 Safari/537.36"
)
HTTP = requests.Session()
HTTP.headers.update({"User-Agent": UA, "Accept-Language": "de-DE,de;q=0.9,en;q=0.8"})
TIMEOUT = 40

# Früher Abbruch (nur im regelmäßigen Lauf): Große Listen (SuccessFactors, Workday) lesen wir nicht jedes Mal ganz.
# Abgebrochen wird erst, wenn alles Folgende ohnehin nie gemeldet würde:
#   - jede bisher gelesene Stelle hat ein Datum, und die Daten fallen von oben nach unten (sonst: ganz lesen),
#   - mehrere Seiten am Stück enthalten nur Stellen, die wir schon kennen,
#   - und deren Datum liegt mehr als EARLY_AGE_DAYS zurück. Ältere Stellen mailt saas.py nicht (MAX_AGE_MAIL_DAYS 14).
# Freitags liest der Lauf alles ganz (KNOWN leer), damit auch still nachgetragene Stellen gespeichert werden.
KNOWN: set[str] = set()
EARLY_AGE_DAYS = 16
EARLY_NOTE = "INFO: Früh beendet"
_early = threading.local()


class _Stopper:
    def __init__(self, pages: int = 2):
        self.need, self.streak, self.last, self.off, self.seen = pages, 0, None, not KNOWN, 0

    def done(self, jobs) -> bool:
        """Nach jeder gelesenen Seite mit deren Stellen aufrufen: True heißt, der Rest darf ungelesen bleiben."""
        jobs = [j for j in jobs if j.url]
        if self.off or not jobs:
            return False
        for j in jobs:
            self.seen += 1
            if j.posted is None or (self.last and j.posted > self.last):
                self.off = True  # ohne Datum oder nicht sortiert: diese Liste ganz lesen
                return False
            if self.seen > 3:  # die ersten drei dürfen angepinnt sein (Workday zeigt manche Stellen oben an)
                self.last = j.posted
        old = (date.today() - self.last).days > EARLY_AGE_DAYS
        self.streak = self.streak + 1 if old and all(j.url in KNOWN for j in jobs) else 0
        if self.streak >= self.need:
            _early.flag = True
            return True
        return False


# Hinweise für Screenreader und Linktexte, die Karriereseiten neben Titel und Ort setzen: "(öffnet in einem neuen
# Tab)", "(öffnet die Anzeige in neuem Tab)", "opens in a new window", "Externer Link", "Jetzt bewerben" …
LINK_NOISE = re.compile(
    r"\(?\s*(?:öffnet|oeffnet)(?:\s+\S+){0,4}?\s+(?:in\s+)?(?:einem\s+)?neue[mn]?\s+(?:tab|fenster|browserfenster)\s*\)?|"
    r"\(?\s*opens?(?:\s+\S+){0,3}?\s+in\s+(?:a\s+)?new\s+(?:tab|window)\s*\)?|"
    r"\(?\s*externer?\s+link\s*\)?|\(?\s*external\s+link\s*\)?|"
    r"^\s*(?:jetzt\s+bewerben|mehr\s+erfahren|zur\s+stelle|details|apply\s+now|learn\s+more|read\s+more)\s*$",
    re.I)


def strip_link_noise(text: str) -> str:
    out = LINK_NOISE.sub(" ", text or "")
    return re.sub(r"\s{2,}", " ", out).strip(" ,;|·-–")


@dataclass
class Job:
    company: str
    title: str
    url: str
    location: str = ""
    posted: date | None = None
    source: str = ""
    extra: dict = field(default_factory=dict)

    def __post_init__(self):
        # Ohne Ort gilt die Stelle als "Ort unbekannt": dann liest der Scan den Ort aus der Anzeige nach
        self.title = strip_link_noise(self.title) if self.title else self.title
        self.location = strip_link_noise(self.location) if self.location else self.location


class SourceError(Exception):
    pass


# ---------------------------------------------------------------- helpers

# Anbieter, die viele unserer Firmen gemeinsam bedienen, bremsen bei zu vielen Anfragen (HTTP 429). Dort fragen
# wir nacheinander mit Abstand (Sekunden), auch wenn mehrere Firmen parallel gelesen werden.
PACE = {"personio": 1.0}
_pace_lock = {k: threading.Lock() for k in PACE}
_pace_last = {k: 0.0 for k in PACE}


def _pace(key: str):
    with _pace_lock[key]:
        wait = _pace_last[key] + PACE[key] - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        _pace_last[key] = time.monotonic()


def _retry_after(r, attempt: int) -> float:
    try:
        return min(60.0, max(1.0, float(r.headers.get("Retry-After", ""))))
    except ValueError:
        return 10.0 * (attempt + 1)


def _get(url, pace: str | None = None, **kw):
    for attempt in range(3):
        if pace:
            _pace(pace)
        try:
            r = HTTP.get(url, timeout=TIMEOUT, **kw)
        except requests.RequestException as e:
            if attempt < 2:
                time.sleep(5 * (attempt + 1))
                continue
            raise SourceError(f"Verbindungsfehler: {str(e)[:100]}")
        if r.status_code == 429 and attempt < 2:
            time.sleep(_retry_after(r, attempt) if pace else 5 * (attempt + 1))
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
        r = _get(f"https://{host}/xml?language=de", pace="personio")
    except SourceError as e:
        if "429" in str(e):  # gebremst: die andere Adresse desselben Anbieters ist genauso gebremst
            raise
        alt = host.replace(".personio.de", ".personio.com") if host.endswith(".de") else \
            host.replace(".personio.com", ".personio.de")
        r = _get(f"https://{alt}/xml?language=de", pace="personio")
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
    # ?country=de in der Adresse: nur Stellen in diesem Land (Konzerne wie Bosch haben weltweit Tausende)
    country = (parse_qs(urlparse(url).query).get("country") or [""])[0]
    extra = f"&country={country}" if re.fullmatch(r"[a-zA-Z]{2}", country) else ""
    out, offset = [], 0
    while True:
        data = _get(f"https://api.smartrecruiters.com/v1/companies/{slug}/postings?limit=100&offset={offset}{extra}").json()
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


def beesite(company, url):
    """BeeSite-Stellenbörsen (Milch & Zucker), z. B. Deutsche Bank: die offene Such-Schnittstelle, die auch die eigene
    Karriereseite nutzt. Adresse: https://api-<firma>.beesite.de/search/?country=46&site=<Seite der Anzeige>
    country: Code des Landes in dieser Börse (Deutsche Bank: 46 = Deutschland); site: Anzeige = site + Nummer."""
    p = urlparse(url)
    q = parse_qs(p.query)
    api = f"{p.scheme}://{p.netloc}/search/"
    country, site = (q.get("country") or [""])[0], (q.get("site") or [""])[0]
    crit = [{"CriterionName": "PositionLocation.Country", "CriterionValue": country}] if country.isdigit() else []
    out, first = [], 1
    while True:
        query = {"LanguageCode": "DE", "SearchCriteria": crit, "SearchParameters": {
            "FirstItem": first, "CountItem": 100, "Sort": [{"Criterion": "PublicationStartDate", "Direction": "DESC"}],
            "MatchedObjectDescriptor": ["PositionID", "PositionTitle", "PositionLocation.CityName", "PublicationStartDate"]}}
        res = _get(api + "?" + urlencode({"data": json.dumps(query)})).json().get("SearchResult") or {}
        items = res.get("SearchResultItems") or []
        for it in items:
            m = it.get("MatchedObjectDescriptor") or {}
            pid = str(m.get("PositionID") or it.get("MatchedObjectId") or "")
            if not pid or not m.get("PositionTitle"):
                continue
            cities = dict.fromkeys(_clean(x.get("CityName")) for x in (m.get("PositionLocation") or []) if x.get("CityName"))
            # Nummer auch vor dem #: manche Stellen in der Kette schneiden den Teil hinter # ab
            link = f"{site}?job={pid}#/professional/job/{pid}" if site else f"{api.replace('/search/', '/jobhtml/')}{pid}.json"
            out.append(Job(company, _clean(m.get("PositionTitle")), link, "; ".join(cities),
                           parse_date(m.get("PublicationStartDate")), "BeeSite"))
        first += 100
        if not items or first > min(res.get("SearchResultCountAll") or 0, 5000):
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
    stop = _Stopper(2)
    while start < 1000:
        params["startrow"] = [str(start)]
        try:
            r = _get(f"{base}/search/?{urlencode(params, doseq=True)}")
        except SourceError:
            if start:
                raise
            break  # keine klassische Suchseite (z. B. careers.uniper.energy): gleich die neuere Schnittstelle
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
        if found == 0 or stop.done(out[-found:]):
            break
        start += 25
        time.sleep(0.5)
    if not out and start == 0:
        out = _successfactors_unify(company, base)
        if not out:
            raise SourceError("SuccessFactors: keine Stellen im HTML gefunden")
    return out


UMLAUT_SPELLING = (("ae", "ä"), ("oe", "ö"), ("ue", "ü"), ("Ae", "Ä"), ("Oe", "Ö"), ("Ue", "Ü"))


def _with_umlauts(place: str) -> str:
    """'Muenchen' -> 'Muenchen (München)': beide Schreibweisen, damit der Ortsabgleich greift, ohne echte
    Schreibweisen wie Soest oder Itzehoe zu verfälschen."""
    alt = place
    for a, b in UMLAUT_SPELLING:
        alt = alt.replace(a, b)
    return place if alt == place else f"{place} ({alt})"


def capgemini(company, url, limit=1000):
    """Capgemini: Die Jobsuche auf capgemini.com lädt ihre Liste aus einer offenen JSON-Schnittstelle (ohne
    Schlüssel); dieselbe Schnittstelle lesen wir, Land aus der Adresse (de-de, sonst Deutschland)."""
    m = re.search(r"capgemini\.com/([a-z]{2}-[a-z]{2})/", url)
    country = m[1] if m else "de-de"
    out, page = [], 1
    while len(out) < limit:
        r = _get("https://cg-jobstream-api.azurewebsites.net/api/job-search",
                 params={"page": page, "size": 100, "country_code": country})
        data = r.json()
        rows = data.get("data") or []
        for j in rows:
            link = j.get("apply_job_url") or ""
            if j.get("title") and link.startswith("http"):
                out.append(Job(company, _clean(j["title"]), link, _with_umlauts(_clean(j.get("location") or "")),
                               parse_date(j.get("updated_at")), "Capgemini"))
        if not rows or page * 100 >= (data.get("count") or 0):
            break
        page += 1
        time.sleep(0.3)
    if not out:
        raise SourceError("Capgemini: keine Stellen")
    return out


def _successfactors_unify(company, base, limit=1000):
    """Neuere SuccessFactors-Seiten ("Unify", z. B. jobs.tuvsud.com) laden die Liste per JavaScript aus einer
    JSON-Schnittstelle; im HTML steht dann keine einzige Stelle."""
    for locale in ("de_DE", "en_US"):
        out, page, total = [], 0, None
        stop = _Stopper(3)
        while len(out) < limit:
            body = {"locale": locale, "pageNumber": page, "sortBy": "date", "keywords": "", "location": "",
                    "facetFilters": {}, "brand": "", "skills": [], "categoryId": 0, "alertId": "", "rcmCandidateId": ""}
            try:
                r = HTTP.post(f"{base}/services/recruiting/v1/jobs", json=body, timeout=TIMEOUT,
                              headers={"Accept": "application/json"})
                data = r.json() if r.status_code < 400 else {}
            except Exception:  # noqa: BLE001
                break
            rows = data.get("jobSearchResult") or []
            total = data.get("totalJobs") or 0
            for row in rows:
                j = row.get("response") or {}
                title = html.unescape(j.get("unifiedStandardTitle") or "")
                slug = html.unescape(j.get("unifiedUrlTitle") or j.get("urlTitle") or "x").replace("&", "%26")
                if not title or not j.get("id"):
                    continue
                place = "; ".join(_clean(p) for p in (j.get("jobLocationShort") or []))
                out.append(Job(company, _clean(title), f"{base}/job/{slug}/{j['id']}-{locale}/", place,
                               parse_date(j.get("unifiedStandardStart")) if locale == "de_DE" else None,
                               "SuccessFactors"))
            page += 1
            if not rows or page * 10 >= total or stop.done(out[-len(rows):]):
                break
            time.sleep(0.3)
        if out:
            return out
    return []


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


def _ld_place(soup) -> str:
    """Arbeitsort(e) aus den strukturierten Daten der Anzeige: "80331 München, DE; New Delhi, IN". Viele Seiten nennen
    den Ort nur dort (rohde-schwarz.com), nicht im Text."""
    out = []
    for s in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(s.string or "")
        except ValueError:
            continue
        items = data if isinstance(data, list) else data.get("@graph", [data]) if isinstance(data, dict) else []
        for it in items:
            if not (isinstance(it, dict) and it.get("@type") == "JobPosting"):
                continue
            locs = it.get("jobLocation") or []
            for loc in (locs if isinstance(locs, list) else [locs]):
                a = (loc or {}).get("address") if isinstance(loc, dict) else None
                if isinstance(a, dict):
                    country = a.get("addressCountry")
                    country = country.get("name") if isinstance(country, dict) else country
                    # Platzhalter weglassen: "- -" (softgarden), "38" (Alloheim), "EUR" (Workday: Region statt Ort)
                    s2 = " ".join(str(x).strip() for x in (a.get("postalCode"), a.get("addressLocality"))
                                  if x and re.search(r"[^\W\d_]{2}|\d{4,5}", str(x)) and str(x).strip() != "EUR")
                    s2 = ", ".join(x for x in (s2, str(country or "").strip()) if x)
                    if s2 and s2 not in out:
                        out.append(s2)
    return "; ".join(out[:5])


def fetch_text(url: str) -> str:
    """Text einer einzelnen Anzeige, ohne Browser. Zuerst die strukturierte Beschreibung (JSON-LD JobPosting, die
    liefern Jobbörse, Workday, softgarden, Personio, Recruitee …), sonst der Seitentext ohne Menüs. Leer, wenn die
    Seite nichts hergibt (nur per JavaScript geladen)."""
    r = HTTP.get(url, timeout=15)
    if r.status_code >= 400:
        return ""
    soup = BeautifulSoup(r.content, "lxml")  # aus den Bytes: so gilt die Zeichenkodierung der Seite
    place = _ld_place(soup)
    text = _ld_description(soup)
    if not text:
        for t in soup(["script", "style", "nav", "header", "footer", "noscript", "form", "svg"]):
            t.decompose()
        box = soup.find(attrs={"itemprop": "description"}) or soup.find("main") or soup.find("article") or soup.body
        text = box.get_text(" ", strip=True) if box else ""
    text = _clean(text)
    if len(text) < 300:
        return ""
    return (f"Arbeitsort laut Anzeige: {place}\n\n" if place else "") + text[:TEXT_MAX]


WORKDAY_JOB = re.compile(r"^(https://([\w-]+)\.wd\d+\.myworkdayjobs\.com)/(?:[a-z]{2}-[A-Z]{2}/)?([^/]+)/(job/.+?)/?$")
# Beschriftete Ortsangabe im Anzeigentext: "Standort: München", "Arbeitsort\n80331 München"
# (Beschriftung allein in der Zeile oder mit Doppelpunkt: "Standort finden" im Menü zählt nicht)
AD_PLACE_LABEL = re.compile(r"(?im)^(?:arbeitsort|einsatzort|dienstort|standort|arbeitsplatz|job location|location|ort)"
                         r"[ \t]*(?:[:：][ \t]*\n?|\n)([^\n]{3,80})")


def ad_place(url: str) -> str | None:
    """Arbeitsort aus der Anzeige selbst, für Stellen, deren Liste keinen (oder nur "Deutschland") nennt. Wie Google
    for Jobs und die großen Jobportale: zuerst die Angabe des Bewerbersystems (Workday-Schnittstelle), dann die
    strukturierten Daten der Anzeige (JSON-LD jobLocation, Pflichtangabe für Google for Jobs), dann eine beschriftete
    Angabe im Text ("Standort: …"). "" wenn die Anzeige keinen Ort nennt, None wenn sie nicht lesbar war.
    Ob die Angabe ein Ort ist, prüft der Aufrufer mit der Ortsliste."""
    wd = WORKDAY_JOB.match(url.split("?")[0])
    if wd:
        base, tenant, site, path = wd.groups()
        try:
            r = HTTP.get(f"{base}/wday/cxs/{tenant}/{site}/{path}", headers={"Accept": "application/json"}, timeout=15)
            if r.status_code == 200:
                info = r.json().get("jobPostingInfo") or {}
                country = ((info.get("country") or {}).get("descriptor") or "").strip()
                where = [x for x in [info.get("location")] + list(info.get("additionalLocations") or []) if x]
                return "; ".join(f"{w}, {country}" if country else w for w in where[:5])
        except (requests.RequestException, ValueError):
            pass
    r = HTTP.get(url, timeout=15)
    if r.status_code in (404, 410):
        return ""
    if r.status_code >= 400:
        return None
    soup = BeautifulSoup(r.content, "lxml")
    place = _ld_place(soup)
    if place:
        return place
    for t in soup(["script", "style", "nav", "header", "footer", "noscript", "form", "svg"]):
        t.decompose()
    import orte
    found = []
    for m in AD_PLACE_LABEL.finditer(soup.get_text("\n", strip=True)):
        f = m.group(1).strip(" :|-–")
        # nur, was die Ortsliste als Ort kennt ("Magdeburg", "80331 München"); "Vollzeit" o. Ä. nicht
        if any(orte.candidates(k.strip()) for k in re.split(r"[,;/|()]", f.lower()) if len(k.strip()) >= 3):
            found.append(f)
    return "; ".join(list(dict.fromkeys(found))[:3])


AA_DETAIL = re.compile(r"arbeitsagentur\.de/jobsuche/jobdetail/([^/?#]+)")
GONE_TEXT = re.compile(r"nicht mehr (?:verfügbar|verfuegbar|aktiv|online|ausgeschrieben)|bereits besetzt|ist abgelaufen|"
                       r"stelle (?:wurde|ist) besetzt|stellenangebot gibt es nicht|existiert nicht mehr|no longer "
                       r"(?:available|accepting|open|active)|position has been filled|job (?:is )?(?:closed|expired)|"
                       r"job not found|page not found|seite nicht gefunden|seite wurde nicht gefunden", re.I)


def ad_alive(url: str) -> bool | None:
    """Ist die Anzeige noch online? False: sicher weg (404/410, Jobbörse oder Workday melden sie nicht mehr, Hinweis
    "nicht mehr verfügbar" in Titel oder Anfang der Seite, Ablaufdatum der strukturierten Daten vorbei, Umleitung auf
    die Startseite). True: noch da. None: nicht sicher (Seite gestört, zu viele Anfragen): später noch einmal."""
    aa = AA_DETAIL.search(url)
    if aa:
        import base64
        ref = base64.b64encode(unquote(aa.group(1)).encode()).decode()
        r = HTTP.get(f"https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v4/jobdetails/{ref}",
                     headers={"X-API-Key": "jobboerse-jobsuche"}, timeout=20)
        return True if r.status_code == 200 else False if r.status_code == 404 else None
    wd = WORKDAY_JOB.match(url.split("?")[0])
    if wd:
        base, tenant, site, path = wd.groups()
        r = HTTP.get(f"{base}/wday/cxs/{tenant}/{site}/{path}", headers={"Accept": "application/json"}, timeout=20)
        if r.status_code in (404, 410):
            return False
        if r.status_code == 200:
            return True
        return None
    r = HTTP.get(url, timeout=20)
    if r.status_code in (404, 410):
        return False
    if r.status_code >= 400:
        return None
    if urlparse(r.url).path.strip("/") == "" and urlparse(url).path.strip("/") != "":
        return False  # zur Startseite umgeleitet: Anzeige gibt es nicht mehr
    if "error=true" in urlparse(r.url).query and "error=true" not in url:
        return False  # Greenhouse leitet geschlossene Stellen auf die Liste mit ?error=true
    soup = BeautifulSoup(r.content, "lxml")
    for s in soup.find_all("script", type="application/ld+json"):
        m = re.search(r'"validThrough"\s*:\s*"(\d{4}-\d{2}-\d{2})', s.string or "")
        if m and m.group(1) < (date.today() - timedelta(days=1)).isoformat():
            return False
    for t in soup(["script", "style", "nav", "header", "footer", "noscript", "svg"]):
        t.decompose()
    head = " ".join(x.get_text(" ", strip=True) for x in soup.find_all(["title", "h1", "h2"])[:4])
    body = (soup.body.get_text(" ", strip=True) if soup.body else "")[:1500]
    return not GONE_TEXT.search(f"{head} {body}")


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
        stop = _Stopper(2)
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
            n_before = len(out)
            for j in data.get("jobPostings", []):
                out.append(Job(company, _clean(j.get("title")),
                               f"{parsed.scheme}://{parsed.netloc}/{lang}/{site}{j.get('externalPath')}",
                               _clean(j.get("locationsText")), parse_relative(j.get("postedOn") or ""),
                               "Workday", {"postedOn": j.get("postedOn")}))
            offset += 20
            if offset >= total or offset >= 1500 or stop.done(out[n_before:]):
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
                      r"\bm/f/d\b|\bf/m/d\b|\bd/m/w\b|\bm/w/x\b|all genders|\(gn\*?\)|"
                      # gegenderte Titel ohne (m/w/d): "Stationsinspektor:in", "Ingenieur*in", "Elektroniker/-in"
                      r"\b[a-zäöüß]{4,}(?::|\*|_|/-?)in\b", re.I)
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
    _settle(page)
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
                          r"job ?portal|job ?opportunities|career opportunities|open (jobs|roles|vacancies)|"
                          r"(view|see|find|explore|browse|search) (all )?(jobs|roles|openings|positions|vacancies)|"
                          r"jobangebote|aktuelle (jobs|stellen)|unsere (jobs|stellen)|vacancies|"
                          r"^jobs$|^karriere$|^careers?$", re.I)


CARD_NOISE = re.compile(r"^(teilen|share|mehr erfahren|mehr|details|zum stellenangebot|zur stelle|jetzt bewerben|"
                        r"bewerben|apply( now)?|learn more|read more|merken|speichern|save|neu|new|top|"
                        r"vollzeit|teilzeit|full[- ]?time|part[- ]?time|befristet|unbefristet|job-?id\b|ref|"
                        r"veröffentlicht|posted|\d)", re.I)


PLACE_LABEL = re.compile(r"^(locations?|standorte?|ort|arbeitsort|einsatzort|dienstort|city|stadt)\s*:\s*(.*)$", re.I)


def _card_place(card: str, title_line: str, title: str) -> str:
    """Ort aus der Karte einer Stellenliste, wenn der Link selbst nur den Titel trägt: die erste kurze Zeile nach
    dem Titel ("Essen, Nordrhein-Westfalen, Germany  •  Job-ID: 532650", "Rostock, Personal, Liebherr-Rostock GmbH").
    Was kein Ort ist, findet die Ortsauflösung später nicht und bleibt dann ohne Ort."""
    lines = [x.strip() for x in (card or "").split("\n") if x.strip()]
    # Karten mit Beschriftungen ("Locations:" / "Garching bei München, Germany", "Standort: Berlin")
    for i, ln in enumerate(lines):
        m = PLACE_LABEL.match(ln)
        if m:
            value = m.group(2).strip() or (lines[i + 1] if i + 1 < len(lines) else "")
            return re.split(r"\s+[•|·]\s+", value)[0][:80]
    if any(ln.endswith(":") for ln in lines):
        return ""  # beschriftete Karte ohne Ortsfeld: die erste Zeile wäre ein anderes Feld ("Teams:")
    lines = card_lines(card, title_line, title)
    return lines[0] if lines else ""


def card_lines(card: str, title_line: str, title: str) -> list[str]:
    """Kurze Zeilen einer Stellenkarte nach dem Titel (Bereich, Kennziffer, Ort ...). Welche davon der Ort ist,
    entscheidet die Ortsauflösung je Liste (saas.card_places): die Spalte, in der bei den meisten Karten ein Ort
    steht."""
    out = []
    for ln in [x.strip() for x in (card or "").split("\n") if x.strip()]:
        if ln in (title_line, title) or ln in title or title in ln or len(ln) > 90:
            continue
        if CARD_NOISE.match(ln) or JOB_TEXT.search(ln) or ln.endswith(":") or not re.search(r"[A-Za-zÄÖÜäöü]{3}", ln):
            continue
        for part in re.split(r"\s+[•|·]\s+", ln):
            if part.strip() and len(out) < 6:
                out.append(part.strip()[:80])
    return out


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
                "for(var i=0;i<e.length && i<3000;i++){var c=" + CARD_JS + "(e[i]);"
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
            # Karten ohne Zeilenumbrüche: "Versuchsingenieur (m/w/d)StuttgartBerufserfahrene…" – Titel endet am
            # (m/w/d), der angeklebte Rest beginnt meist mit dem Ort
            glued = re.match(r"(.+?\((?:[mwdfx]|div|gn)(?:\s*[/|,]\s*(?:[mwdfx]|div|gn))+\))(?=[A-ZÄÖÜ])(.+)$", text)
            glued_place = ""
            if glued:
                text = glued[1]
                glued_place = re.split(r"(?<=[a-zäöüß])(?=[A-ZÄÖÜ])", glued[2])[0][:60]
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
            loc_line = loc_line or glued_place or _card_place(ctx, title_line, text)
            extra = {"card": card_lines(ctx, title_line, text)} if ctx else {}
            ctx = _clean(ctx)[:400]
            dm = re.search(r"\d{1,2}\.\d{1,2}\.\d{4}|\d{4}-\d{2}-\d{2}", ctx)
            jobs[href] = Job(company, text, href, _clean(loc_line), parse_date(dm[0]) if dm else None, "Browser",
                             {"context": ctx, **extra})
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


ALL_LINKS_JS = "() => Array.from(document.querySelectorAll('a[href]')).slice(0, 4000).map(a => a.href).join('\\u0001')"


def _links(page) -> list[str]:
    try:
        return [h for h in (page.evaluate(ALL_LINKS_JS) or "").split("\u0001") if h.startswith("http")]
    except Exception:  # noqa: BLE001
        return []


def _load_light(page, url):
    """Folgeseite einer Liste: ohne Scrollen und Warten auf Ruhe, das macht große Listen schnell."""
    resp = page.goto(url, timeout=45000, wait_until="domcontentloaded")
    if resp and resp.status >= 400:
        raise SourceError(f"HTTP {resp.status}")
    try:
        page.wait_for_load_state("load", timeout=8000)
    except Exception:  # noqa: BLE001
        pass
    page.wait_for_timeout(600)


def _api_job(company, title, url, loc, posted):
    return Job(company, _clean(title), url, _clean(loc), posted, "Browser (Schnittstelle)")


def _page_by_param(page, company, jobs: dict, list_url: str, enlarged: bool, info) -> int:
    """Liste über den Seitenparameter ihrer Links durchblättern (?pageNum=1, ?jobOffset=6 …).
    Gibt die Zahl neuer Stellen zurück."""
    if not info:
        return 0
    key, kind, step, _top = info
    query = dict(parse_qs(urlparse(list_url).query))
    cur = int(query[key][0]) if key in query and query[key][0].isdigit() else (0 if kind == "offset" else None)
    if kind == "offset":
        step = 100 if enlarged else (step or len(jobs))
    added, until = 0, time.monotonic() + PA.PAGING_SECONDS
    for n in range(1, PA.MAX_REQUESTS + 1):
        if len(jobs) >= PA.MAX_JOBS or time.monotonic() > until:
            break
        if kind == "offset":
            value = (cur or 0) + n * step
        else:
            value = (cur if cur is not None else (1 if _top and _top >= 1 else 0)) + n
        nxt = PA.set_param(list_url, key, value)
        try:
            _load_light(page, nxt)
            more, _ = _extract(page, company, nxt)
        except Exception:  # noqa: BLE001
            break
        new = {k: v for k, v in more.items() if k not in jobs}
        if not new:
            break
        jobs.update(new)
        added += len(new)
    return added


def generic_browser(company, url, browser: Browser):
    """Beliebige Karriereseite im echten Browser öffnen und Stellenlinks erkennen.
    Stehen dort kaum Stellen, folgt sie einmal einem Link wie 'Stellenangebote' oder 'Zum Jobportal' (auch auf eine
    Subdomain oder ein Bewerbersystem) und nimmt die Seite mit mehr Stellen.
    Gibt (Stellen, URL der gelesenen Liste, Link auf ein direkt lesbares Bewerberportal oder None) zurück."""
    page = browser.page()
    captured = PA.attach(page)  # JSON-Antworten der Seite: viele Portale laden ihre Liste von einer Schnittstelle
    try:
        _load(page, url)
        jobs, nav = _extract(page, company, url)
        portal = _portal_link(page)
        final = url
        here = page.url.split("#")[0].rstrip("/")
        nav = [n for n in nav if n.split("#")[0].rstrip("/") != here]
        # wenige Stellen, aber eine Liste mit Seitenzahlen: hier blättern statt weiterzuspringen (Siemens, 6 je Seite)
        if len(jobs) < FEW_JOBS and nav and not portal and not (jobs and PA.link_paging(page.url, _links(page))):
            target = nav[0]
            try:
                _load(page, target)
                more, _ = _extract(page, company, target)
                portal = _portal_link(page)
                if len(more) > len(jobs):
                    jobs, final = more, page.url
            except Exception:  # noqa: BLE001
                pass
        if not portal:
            # 1. die Schnittstelle der Seite, mit allen Folgeseiten (Eightfold, Phenom, eigene Portale)
            api = PA.phenom_jobs(page, company, _links(page), _api_job, parse_date) \
                or PA.api_jobs(page, company, captured, _links(page), _api_job, parse_date)
            if len(api) > len(jobs):
                jobs = api
            elif len(jobs) >= 3:
                # 2. fertiges HTML: 100 Einträge je Seite, dann über den Seitenparameter blättern, sonst "weiter"
                list_url, enlarged, links = page.url, False, _links(page)
                paging = PA.link_paging(page.url, links)
                big = PA.size_variant(page.url, links)
                if big:
                    try:
                        _load_light(page, big)
                        more, _ = _extract(page, company, big)
                        if len(more) > len(jobs):
                            jobs.update(more)
                            list_url, enlarged = big, True
                    except Exception:  # noqa: BLE001
                        pass
                if not _page_by_param(page, company, jobs, list_url, enlarged, paging) and len(jobs) >= 5:
                    _follow_pages(page, company, jobs)
        if not jobs and not portal:
            body = page.evaluate("() => document.body ? document.body.innerText : ''") or ""
            if NO_JOBS.search(body):
                raise NoOpenings("Seite meldet keine offenen Stellen")
            _snapshot(page, url, body)
        return list(jobs.values()), final, portal
    finally:
        page.context.close()


# Link zur nächsten Seite einer Stellenliste (job.deloitte.com/search?page=2 usw.)
NEXT_PAGE_JS = """() => {
  const sel = ['a[rel="next"]', 'a[aria-label*="chste Seite" i]', 'a[aria-label="Next page" i]',
               'a[aria-label="Next" i]', 'a[title*="chste Seite" i]'];
  for (const s of sel) { const a = document.querySelector(s); if (a && a.href) return a.href; }
  for (const a of document.querySelectorAll('a[href]')) {
    const t = (a.innerText || '').trim();
    if (/^(weiter|nächste seite|nächste|next page|next)$/i.test(t)) return a.href;
  }
  return '';
}"""
MAX_PAGES = 25


# Knopf "Weiter" ohne Link: Listen, die per JavaScript blättern (jobs.sap.com: "Als Nächstes")
# Karte einer Stelle: li/tr/article, sonst der größte umgebende Block, in dem kein weiterer Link mit demselben
# Pfadanfang steht (z. B. <div class="result">Titel, Bereich, Kennziffer, Ort</div> ohne Listenelemente)
CARD_JS = ("(function(a){var c=a.closest('li,tr,article');if(c)return c;"
           "if((a.innerText||'').trim().length<8)return null;"
           "var h=String(a.href||''),p=h.split('?')[0].replace(/[^\\/]*\\/?$/,''),best=null,n=a.parentElement;"
           "if(p.length<12)return null;"
           "for(var k=0;k<6&&n&&n!==document.body;k++){var as=n.querySelectorAll('a[href]'),o=false;"
           "for(var j=0;j<as.length;j++){var g=String(as[j].href||'');if(g!==h&&g.indexOf(p)===0){o=true;break;}}"
           "if(o)break;best=n;n=n.parentElement;}"
           "return best&&(best.innerText||'').length<600?best:null;})")
CARD_JS = "(function(a){try{return " + CARD_JS + "(a);}catch(x){return null;}})"

# Fingerabdruck der Links auf der Seite: nach einem Klick auf "Weiter" warten, bis sich die Liste geändert hat
LINKS_SIG_JS = "() => Array.from(document.querySelectorAll('a[href]')).map(a => a.href).join('|').length + ':' + " \
               "Array.from(document.querySelectorAll('a[href]')).slice(0, 400).map(a => a.href).join('|')"

NEXT_BUTTON_JS = """() => {
  const ok = /^(weiter|nächste( seite)?|als nächstes|next( page)?|›|»|>)$/i;
  for (const b of document.querySelectorAll('button, [role="button"], a:not([href]), a[href="#"], a[href^="javascript"]')) {
    const t = (b.innerText || '').trim() || (b.getAttribute('aria-label') || '').trim() || (b.title || '').trim();
    if (!ok.test(t) && !/^(nächste seite|next page|go to next page|zur nächsten seite)$/i.test(b.getAttribute('aria-label') || '')) continue;
    if (b.disabled || b.getAttribute('aria-disabled') === 'true' || /(^|\\s)(is-)?disabled(\\s|$)/i.test(b.className)) continue;
    const r = b.getBoundingClientRect(); if (!r.width || !r.height) continue;
    b.click(); return true;  // per Skript: ein Cookie-Hinweis darüber stört so nicht
  }
  return false;
}"""


def _settle(page, most: float = 8.0):
    """Warten, bis die Links der Seite sich nicht mehr ändern: Listen, die nach dem Laden per Skript nachkommen
    (z. B. WordPress admin-ajax), sind sonst manchmal noch nicht da. Ruhige Seiten kostet das eine Sekunde."""
    end, last, same = time.monotonic() + most, None, 0
    while time.monotonic() < end:
        try:
            sig = page.evaluate(LINKS_SIG_JS)
        except Exception:  # noqa: BLE001
            return
        same = same + 1 if sig == last else 0
        if same >= 2:
            return
        last = sig
        page.wait_for_timeout(500)


# Fingerabdruck nur der Links unter dem Pfad der bisherigen Stellen: Karten, Werbung u. Ä. ändern sonst auch Links
JOB_SIG_JS = "(p) => Array.from(document.querySelectorAll('a[href]')).map(a => String(a.href || ''))" \
             ".filter(h => h.indexOf(p) === 0).join('|')"


def _click_next(page, job_urls=()) -> bool:
    urls = [u for u in job_urls if u.startswith("http")]
    prefix = os.path.commonprefix(urls[:50]) if len(urls) >= 2 else ""
    prefix = prefix if len(prefix) >= 12 else ""
    try:
        before = page.evaluate(JOB_SIG_JS, prefix) if prefix else page.evaluate(LINKS_SIG_JS)
        if not page.evaluate(NEXT_BUTTON_JS):
            return False
        try:  # bis die Liste wirklich gewechselt hat (Seiten, die nachladen, brauchen mal 1, mal 8 Sekunden)
            if prefix:
                page.wait_for_function(f"([b, p]) => ({JOB_SIG_JS})(p) !== b", arg=[before, prefix], timeout=20000,
                                       polling=300)
            else:
                page.wait_for_function(f"(b) => ({LINKS_SIG_JS})() !== b", arg=before, timeout=15000, polling=300)
        except Exception:  # noqa: BLE001
            pass
        try:
            page.wait_for_load_state("networkidle", timeout=5000)
        except Exception:  # noqa: BLE001
            pass
        page.wait_for_timeout(500)
        return True
    except Exception:  # noqa: BLE001
        return False


def _follow_pages(page, company, jobs: dict, max_pages: int = MAX_PAGES):
    """Seitenweise Stellenlisten bis zum Ende lesen: über Links "Weiter" (nur auf derselben Domain) oder, ohne Link,
    über einen Knopf "Weiter". Hört nach PA.PAGING_SECONDS auf und sobald eine Seite keine neuen Stellen bringt."""
    seen, until = {page.url.split("#")[0]}, time.monotonic() + PA.PAGING_SECONDS
    for _ in range(PA.MAX_REQUESTS):
        if time.monotonic() > until:
            return
        try:
            nxt = (page.evaluate(NEXT_PAGE_JS) or "").split("#")[0]
        except Exception:  # noqa: BLE001
            return
        url = page.url
        if nxt.startswith("http") and urlparse(nxt).netloc == urlparse(page.url).netloc:
            if nxt in seen or len(seen) > max_pages:
                return
            seen.add(nxt)
            try:
                _load(page, nxt)
            except Exception:  # noqa: BLE001
                return
            url = nxt
        elif not _click_next(page, list(jobs)[-10:]):
            return
        try:
            more, _ = _extract(page, company, url)
        except Exception:  # noqa: BLE001
            return
        new = {k: v for k, v in more.items() if k not in jobs}
        if not new:
            return
        jobs.update(new)


# Seiten, auf denen die Regeln keine Stelle erkannt haben: Text und Links für die KI (saas.rescue_empty).
# Schlüssel ist die gelesene Adresse; aus dem Browser-Prozess werden sie an den Aufrufer zurückgegeben.
SNAPSHOTS: dict[str, dict] = {}


def _snapshot(page, key: str, body: str):
    try:
        raw = page.evaluate("() => {var o='';var e=document.querySelectorAll('a[href]');"
                            "for(var i=0;i<e.length && i<1500;i++){o+=String(e[i].href||'')+'\\u0001'+"
                            "String(e[i].innerText||e[i].textContent||'').trim().replace(/\\s+/g,' ')+'\\u0002';}"
                            "return o}") or ""
    except Exception:  # noqa: BLE001
        raw = ""
    links, seen = [], set()
    for item in raw.split("\u0002"):
        if "\u0001" not in item:
            continue
        href, text = item.split("\u0001", 1)
        href = href.split("#")[0]
        if not href.startswith("http") or href in seen or re.search(r"\.(jpg|png|svg|zip)$", href, re.I):
            continue
        seen.add(href)
        links.append((text[:100], href))
    # Eingebettete Bewerbersysteme (iframe, z. B. hrtool24, d.vinci): deren Text und Links gehören dazu
    for fr in page.frames[1:6]:
        try:
            ftext = fr.evaluate("() => document.body ? document.body.innerText : ''") or ""
            fraw = fr.evaluate("() => {var o='';var e=document.querySelectorAll('a[href]');"
                               "for(var i=0;i<e.length && i<500;i++){o+=String(e[i].href||'')+'\\u0001'+"
                               "String(e[i].innerText||'').trim().replace(/\\s+/g,' ')+'\\u0002';}return o}") or ""
        except Exception:  # noqa: BLE001
            continue
        if len(ftext.strip()) > 40:
            body += f"\n\n[Eingebettet: {fr.url[:120]}]\n{ftext}"
        for item in fraw.split("\u0002"):
            if "\u0001" in item:
                href, text = item.split("\u0001", 1)
                if href.startswith("http") and href not in seen:
                    seen.add(href)
                    links.append((text[:100], href.split("#")[0]))
    SNAPSHOTS[key] = {"url": page.url, "text": re.sub(r"\n\s*\n+", "\n", body)[:15000], "links": links[:300]}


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
    if ".beesite.de/search" in u:
        return "beesite"
    if "capgemini.com" in u and re.search(r"/(careers|karriere|jobs?)\b|job-search", u):
        return "capgemini"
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


def _worker(company, careers_url, q, known=None):
    if known:
        KNOWN.update(known)
    b = Browser()
    try:
        q.put((*fetch_company(company, careers_url, b), SNAPSHOTS))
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
    hosts = {urlparse(u.strip().split(" ")[0]).netloc for u in careers_url.split("|") if u.strip()} - {""}
    # nur die Adressen, die dieser Firma gehören können (eigene Hosts, dazu Workday hinter einer Karriereseite)
    known = {u for u in KNOWN if (h := urlparse(u).netloc) in hosts or h.endswith("myworkdayjobs.com")} if KNOWN else None
    p = ctx.Process(target=_worker, args=(company, careers_url, q, known), daemon=True)
    p.start()
    try:
        res = q.get(timeout=timeout)
        if len(res) == 4:
            SNAPSHOTS.update(res[3])
            res = res[:3]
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
    if kind == "capgemini":
        return capgemini(company, url)
    if kind == "beesite":
        return beesite(company, url)
    raise SourceError(f"unbekannte Art {kind}")


def _read_url(company: str, url: str, browser: Browser):
    """Eine Adresse lesen. Gibt (Stellen, Art, Hinweise, tatsächlich gelesene Liste) zurück; wirft bei Fehlern."""
    url = url.split(" (")[0].strip() if "myworkdayjobs" not in url else url
    kind = detect(url)
    forced = url.endswith("#browser")
    url = re.sub(r"\s*#browser$", "", url)
    original, sniffed = url, False
    if kind == "browser" and not forced and sniff(url) == "successfactors":
        p = urlparse(url)
        # eine schon gefilterte Suche (?locationsearch=Germany) bleibt, wie sie ist
        search = url if p.path.startswith("/search") else f"{p.scheme}://{p.netloc}/search/?q=&locationsearch="
        kind, url, sniffed = "successfactors", search, True
    notes, final = [], url
    _early.flag = False
    if kind in ("greenhouse", "personio", "recruitee", "lever", "ashby", "smartrecruiters", "workday", "capgemini",
                "beesite"):
        jobs = _read(kind, company, url, browser)
    elif kind == "successfactors":
        try:
            jobs = successfactors(company, url)
        except SourceError as e:
            if sniffed:
                # Seite verlinkt nur auf SuccessFactors, zeigt ihre Stellen aber selbst (careers.uniper.energy):
                # die ursprüngliche Seite ganz normal lesen
                return _read_url(company, original + " #browser", browser)
            if "keine Stellen im HTML" not in str(e):
                raise
            # Seite lädt per JavaScript: im echten Browser öffnen
            if browser is None:
                jobs, _, errs = fetch_company_isolated(company, url + " #browser")
                kind = "successfactors>browser"
                notes.extend(errs)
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
                    jobs, final, kind = more, portal, f"browser>{pk}"
            except Exception as e:  # noqa: BLE001
                notes.append(f"INFO: Portal {portal} nicht lesbar: {str(e)[:100]}")
    if getattr(_early, "flag", False):
        notes.append(f"{EARLY_NOTE}: {len(jobs)} Stellen gelesen, der Rest war schon bekannt")
    return jobs, kind, notes, final


def _listing_elsewhere(url: str) -> str | None:
    """Link von einer Einstiegsseite ('Karriere bei uns') zur eigentlichen Stellenliste, ohne Browser."""
    import discover as D  # erst hier: discover braucht sources nicht, aber so bleibt der Import schlank
    try:
        target = D.portal_link(url)
    except Exception:  # noqa: BLE001
        return None
    if target and target.split("#")[0].rstrip("/") != url.split("#")[0].rstrip("/"):
        return target
    return None


_robots: dict[str, object] = {}
_robots_lock = threading.Lock()


def robots_rules(text: str) -> list[tuple[bool, str]]:
    """Regeln der robots.txt für alle Programme ("User-agent: *") als (erlaubt, Muster)."""
    rules, group, in_rules = [], False, False
    for line in text.splitlines():
        line = line.split("#", 1)[0].strip()
        if ":" not in line:
            continue
        key, val = (x.strip() for x in line.split(":", 1))
        key = key.lower()
        if key == "user-agent":
            if in_rules:  # neue Gruppe beginnt
                group, in_rules = False, False
            group = group or val == "*"
        elif key in ("allow", "disallow"):
            in_rules = True
            if group and val:
                rules.append((key == "allow", val))
    return rules


def robots_match(rules: list[tuple[bool, str]], url: str) -> bool:
    """Nach RFC 9309 (wie Google): die längste passende Regel entscheidet, bei Gleichstand gewinnt Erlauben.
    Pythons robotparser nimmt dagegen die erste passende Zeile und sperrt so z. B. Infineon fälschlich
    ("Disallow: /" vor "Allow: /careers")."""
    u = urlparse(url)
    path = (u.path or "/") + (f"?{u.query}" if u.query else "")
    best, allowed = -1, True
    for allow, pat in rules:
        rx = re.escape(pat.rstrip("$")).replace(r"\*", ".*") + ("$" if pat.endswith("$") else "")
        if re.match(rx, path) and (len(pat) > best or (len(pat) == best and allow)):
            best, allowed = len(pat), allow
    return allowed


def robots_allows(url: str) -> bool:
    """Erlaubt die robots.txt der Seite den Abruf dieser Adresse (Regeln für alle Programme, "*")? Einmal je Seite
    und Prozess gelesen. Fehlt die Datei oder ist sie nicht erreichbar, gilt der Abruf als erlaubt."""
    u = urlparse(re.sub(r"\s*#browser$", "", url))
    if not u.scheme.startswith("http") or not u.netloc:
        return True
    host = f"{u.scheme}://{u.netloc}"
    with _robots_lock:
        rules = _robots.get(host)
    if rules is None:
        rules = []
        try:
            r = HTTP.get(host + "/robots.txt", timeout=15)
            if r.status_code < 400 and "<html" not in r.text[:500].lower():
                rules = robots_rules(r.text)
        except Exception:  # noqa: BLE001
            pass
        with _robots_lock:
            _robots[host] = rules
    return robots_match(rules, re.sub(r"\s*#browser$", "", url))


def fetch_company(company: str, careers_url: str, browser: Browser):
    """Alle Stellen einer Firma lesen. careers_url darf mehrere URLs mit ' | ' enthalten.
    Liegt die eigentliche Stellenliste woanders (z. B. Workday hinter der Karriereseite), steht in errors
    "INFO: Stellenportal <url>"; der Aufrufer kann den Link dann ersetzen.
    Liefert eine Seite keine einzige Stelle, sucht sie einmal nach einem Link zur eigentlichen Stellenliste
    (z. B. "To the job portal" -> jobs.firma.com) und liest diese. So heilen veraltete Karriere-Links von selbst."""
    all_jobs, kinds, errors = [], [], []
    for url in [u.strip() for u in careers_url.split("|") if u.strip()]:
        kind = detect(url)
        if not robots_allows(url):  # wie Suchmaschinen: was die Seite für Programme sperrt, lesen wir nicht
            kinds.append(kind)
            errors.append("robots.txt der Seite erlaubt den Abruf nicht")
            continue
        try:
            jobs, kind, notes, final = _read_url(company, url, browser)
            errors.extend(notes)
        except NoOpenings as e:
            kinds.append(kind)
            errors.append(f"INFO: {e}")
            continue
        except Exception as e:  # noqa: BLE001
            jobs, final = [], url
            errors.append(f"{kind}: {str(e)[:150]}")
        if not jobs:
            target = _listing_elsewhere(re.sub(r"\s*#browser$", "", url))
            if target and robots_allows(target):
                try:
                    more, k2, notes2, final2 = _read_url(company, target, browser)
                    if more:
                        jobs, kind, final = more, f"{kind}>{k2}", final2
                        errors[:] = [x for x in errors if x.startswith("INFO")] + notes2
                except Exception as e:  # noqa: BLE001
                    errors.append(f"INFO: Stellenliste {target} nicht lesbar: {str(e)[:100]}")
        kinds.append(kind)
        if jobs and final.split("#")[0].rstrip("/") != re.sub(r"\s*#browser$", "", url).split("#")[0].rstrip("/"):
            errors.append(f"INFO: Stellenportal {final}")
        all_jobs.extend(jobs)
    return all_jobs, "+".join(kinds), errors
