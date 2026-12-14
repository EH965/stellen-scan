"""Firmen in der Region finden und ihre Karriereseiten aufspüren, ohne KI.

- geocode():        Ort oder PLZ -> Koordinaten (Nominatim, OpenStreetMap)
- guess_website():  Webseite aus dem Firmennamen raten und prüfen
- inspect_site():   Startseite lesen: Karriere-Link und Logo
- check_careers():  Karriereseite öffnen und prüfen, ob sie erreichbar ist und nach Stellen aussieht
"""
from __future__ import annotations

import ipaddress
import math
import re
import socket
import threading
import time
import unicodedata
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup

UA_BOT = "Stellen-Scan/1.0 (Jobsuche; +https://stellen-scan.site)"
UA_BROWSER = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
              "Chrome/131.0 Safari/537.36")
HTTP = requests.Session()
HTTP.headers.update({"User-Agent": UA_BROWSER, "Accept-Language": "de-DE,de;q=0.9,en;q=0.8"})
TIMEOUT = 15

CAREER_TEXT = re.compile(r"karriere|jobs?\b|stellen|stellenangebote|offene positionen|arbeiten bei|"
                         r"career|careers|join us|work with us|vacanc|bewerb", re.I)
CAREER_HREF = re.compile(r"karriere|/jobs?\b|/jobs?/|stellen|career|join|vacanc|bewerb", re.I)
ATS_HOSTS = re.compile(r"personio\.(de|com)|softgarden\.(io|de)|join\.com|greenhouse\.io|lever\.co|"
                       r"recruitee\.com|smartrecruiters\.com|myworkdayjobs\.com|successfactors|"
                       r"rexx-systems\.com|onlyfy|prescreen|d\.vinci|dvinci|concludis|ashbyhq\.com|"
                       r"bite\.ai|jobs\.b-ite|umantis|haufe|talention|coveto|kenjo|factorial|"
                       r"jobbase|hr4you|milch-zucker|perbit|teamtailor", re.I)
JOB_WORDS = re.compile(r"stellen|stellenangebot|jobs?\b|karriere|bewerb|position|career|vacanc|"
                       r"\(m/w/d\)|\(w/m/d\)|\(m/f/d\)|ausbildung|einstieg", re.I)
COMMON_PATHS = ["/karriere", "/jobs", "/karriere/stellenangebote", "/de/karriere", "/career", "/careers",
                "/stellenangebote", "/unternehmen/karriere", "/de/jobs", "/en/careers"]
LEGAL = re.compile(r"\b(gmbh|ag|se|kg|kgaa|mbh|co|ug|ohg|e\.?\s?v\.?|inc|ltd|holding|gruppe|group|"
                   r"haftungsbeschränkt|& co\.?)\b\.?", re.I)

# ---------------------------------------------------------------- Sicherheit beim Abrufen

def public_url(url: str) -> bool:
    """Nur http(s) auf öffentliche Adressen, damit kein interner Dienst abgefragt wird."""
    try:
        p = urlparse(url)
        if p.scheme not in ("http", "https") or not p.hostname:
            return False
        for info in socket.getaddrinfo(p.hostname, None):
            ip = ipaddress.ip_address(info[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                return False
        return True
    except Exception:  # noqa: BLE001
        return False


def get(url: str, timeout=TIMEOUT):
    if not public_url(url):
        raise ValueError("Adresse nicht erlaubt")
    r = HTTP.get(url, timeout=timeout, allow_redirects=True)
    return r


# ---------------------------------------------------------------- Ort und Umkreis

def geocode(place: str, near: tuple[float, float] | None = None, country: str | None = "de") -> tuple[float, float] | None:
    """near: gleichnamige Orte in dieser Gegend bevorzugen ("Taufkirchen" bei München, nicht an der Vils).
    country=None sucht weltweit (Arbeitsorte im Ausland: "San Antonio", "Port San Antonio")."""
    params = {"q": place, "format": "json", "limit": 1}
    if country:
        params["countrycodes"] = country
    if near:
        lat, lon = near
        params.update({"viewbox": f"{lon - 0.8},{lat + 0.5},{lon + 0.8},{lat - 0.5}", "bounded": 0})
    try:
        r = requests.get("https://nominatim.openstreetmap.org/search", params=params,
                         headers={"User-Agent": UA_BOT}, timeout=20)
        data = r.json() if r.ok else []
        if data:
            return float(data[0]["lat"]), float(data[0]["lon"])
    except Exception:  # noqa: BLE001
        pass
    return None


def _settlement(place: str, country: str | None = None) -> list:
    with _geo_lock:
        wait = 1.05 - (time.time() - _geo_last[0])
        if wait > 0:
            time.sleep(wait)
        params = {"q": place, "format": "json", "limit": 1, "featureType": "settlement", "addressdetails": 1}
        if country:
            params["countrycodes"] = country
        try:
            r = requests.get("https://nominatim.openstreetmap.org/search", params=params,
                             headers={"User-Agent": UA_BOT}, timeout=20)
            data = r.json() if r.ok else []
            _geo_ok.ok = r.ok
        except Exception:  # noqa: BLE001
            data = []
            _geo_ok.ok = False
        _geo_last[0] = time.time()
    return data


_geo_ok = threading.local()


def geo_lookup_ok() -> bool:
    """Hat die letzte Nominatim-Anfrage dieses Threads fehlerfrei geantwortet (auch wenn sie nichts fand)?"""
    return getattr(_geo_ok, "ok", False)


def settlement_in_germany(place: str) -> tuple[float, float] | None:
    """Koordinaten, wenn der Ort in Deutschland liegt. Gesucht werden nur Städte, Gemeinden und Dörfer, zuerst
    weltweit: mit countrycodes=de allein fände Nominatim für "Utrecht", "Graz" oder "Kent" gleichnamige Straßen in
    Deutschland. Liegt der bekannteste Ort in Österreich oder der Schweiz, wo viele Ortsnamen auch in Deutschland
    vorkommen (Neunkirchen, Pfaffenhofen), zählt eine deutsche Gemeinde gleichen Namens. Höchstens eine Anfrage pro
    Sekunde (Regeln von Nominatim)."""
    data = _settlement(place)
    cc = (data[0].get("address") or {}).get("country_code") if data else None
    if cc == "de":
        return float(data[0]["lat"]), float(data[0]["lon"])
    if cc in ("at", "ch"):
        data = _settlement(place, "de")
        if data:
            return float(data[0]["lat"]), float(data[0]["lon"])
    return None


def km_between(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


_geo_cache: dict[str, tuple[float, float] | None] = {}
_geo_last = [0.0]
_geo_lock = threading.Lock()


def geocode_cached(place: str, near: tuple[float, float] | None = None, country: str | None = "de") -> tuple[float, float] | None:
    """Wie geocode(), aber mit Zwischenspeicher und höchstens einer Anfrage pro Sekunde (Regeln von Nominatim)."""
    key = (place or "").strip().lower()
    if not key:
        return None
    key_near = f"{key}@{near[0]:.1f},{near[1]:.1f}" if near else key
    if not country:
        key_near = f"welt:{key_near}"
    with _geo_lock:
        if key_near not in _geo_cache:
            wait = 1.1 - (time.time() - _geo_last[0])
            if wait > 0:
                time.sleep(wait)
            _geo_cache[key_near] = geocode(place, near, country)
            _geo_last[0] = time.time()
        return _geo_cache[key_near]


# ---------------------------------------------------------------- Webseite und Karriereseite

def ascii_fold(s: str) -> str:
    s = s.lower().replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")
    return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()


def name_tokens(name: str) -> list[str]:
    n = ascii_fold(LEGAL.sub(" ", name.lower()))
    return [w for w in re.split(r"[^a-z0-9]+", n) if len(w) >= 2 and w not in ("i", "g", "ig")]


def guess_website(name: str) -> str | None:
    """Domain aus dem Namen raten (muster-aerospace.de, musteraerospace.de, muster.de) und prüfen."""
    words = name_tokens(name)
    if not words:
        return None
    cands = []
    for parts in (words[:3], words[:2], words[:1]):
        for joiner in ("-", ""):
            slug = joiner.join(parts)
            if len(slug) >= 3:
                for tld in (".de", ".com"):
                    d = slug + tld
                    if d not in cands:
                        cands.append(d)
    key = words[0]
    for d in cands[:8]:
        multi = "-" in d or len(d.split(".")[0]) > len(key)
        for url in (f"https://www.{d}", f"https://{d}"):
            try:
                r = get(url, timeout=8)
            except Exception:  # noqa: BLE001
                continue
            if r.status_code >= 400:
                continue
            text = ascii_fold(r.text[:400000])
            # Firmenname auf der Seite, oder die Domain besteht aus mehreren Wörtern des Namens
            if key in text or (multi and len(key) >= 4):
                return r.url
            break
    return None


def _same_site(a: str, b: str) -> bool:
    ha, hb = urlparse(a).netloc.lower(), urlparse(b).netloc.lower()
    return ha.split(".")[-2:] == hb.split(".")[-2:]


def inspect_site(website: str) -> dict:
    """Startseite lesen. Gibt {'careers': url|None, 'logo': url|None, 'final': url} zurück."""
    out = {"careers": None, "logo": None, "final": website}
    try:
        r = get(website)
    except Exception:  # noqa: BLE001
        return out
    if r.status_code >= 400:
        return out
    out["final"] = r.url
    soup = BeautifulSoup(r.text, "lxml")
    # Logo: großes Icon bevorzugen
    icons = []
    for link in soup.find_all("link", href=True):
        rel = " ".join(link.get("rel") or []).lower()
        if "icon" in rel:
            size = 0
            m = re.search(r"(\d+)x\d+", link.get("sizes") or "")
            if m:
                size = int(m[1])
            if "apple-touch" in rel:
                size = max(size, 180)
            icons.append((size, urljoin(r.url, link["href"])))
    icons.sort(reverse=True)
    out["logo"] = icons[0][1] if icons else urljoin(r.url, "/favicon.ico")
    # Karriere-Link
    best, best_score = None, 0
    for a in soup.find_all("a", href=True):
        href = urljoin(r.url, a["href"].strip())
        if not href.startswith("http"):
            continue
        text = " ".join(a.get_text(" ").split())[:80]
        score = 0
        if ATS_HOSTS.search(href):
            score += 6
        if CAREER_TEXT.search(text):
            score += 4
        if CAREER_HREF.search(urlparse(href).path):
            score += 3
        if not score:
            continue
        if not _same_site(href, r.url) and not ATS_HOSTS.search(href):
            continue
        if re.search(r"\.(pdf|jpg|png|zip)$|mailto:|linkedin|xing|facebook|instagram|kununu|indeed|stepstone",
                     href, re.I):
            continue
        if score > best_score:
            best, best_score = href, score
    out["careers"] = best
    return out


def try_common_paths(website: str) -> str | None:
    base = f"{urlparse(website).scheme}://{urlparse(website).netloc}"
    for path in COMMON_PATHS:
        try:
            r = get(base + path, timeout=8)
        except Exception:  # noqa: BLE001
            continue
        if r.status_code < 400 and JOB_WORDS.search(r.text[:200000]) and \
                r.url.rstrip("/") != base.rstrip("/"):
            return r.url
    return None


def find_careers(website: str) -> tuple[str | None, str | None, str]:
    """(Karriereseite, Logo, tatsächliche Webseite)."""
    info = inspect_site(website)
    careers = info["careers"] or try_common_paths(info["final"])
    return careers, info["logo"], info["final"]


PORTAL_TEXT = re.compile(r"stellenangebote|offene stellen|offene positionen|alle jobs|alle stellen|job ?portal|"
                         r"stellenportal|jobbörse|stellenbörse|job ?search|search jobs|open positions|current openings|"
                         r"zu den (jobs|stellen|angeboten)|jobs anzeigen|stellen anzeigen|job ?opportunities|"
                         r"career opportunities|open (jobs|roles|vacancies)|(view|see|find|explore|browse) (all )?(jobs|roles|"
                         r"openings|positions|vacancies)|to the jobs?\b|zum (job|stellen|karriere)portal|jobangebote|"
                         r"aktuelle (jobs|stellen|angebote)|unsere (jobs|stellen)|vacancies", re.I)


# Pfade, unter denen Firmen ihre Stellenübersicht führen (evomotiv.de/jobs/ neben evomotiv.de/karriere/)
JOB_PATH = re.compile(r"^/(?:[a-z]{2}(?:-[a-z]{2})?/)?(?:jobs|stellen|stellenangebote|offene-stellen|stellenmarkt|"
                      r"jobboerse|jobbörse|jobangebote|vacancies|open-positions|openings)/?$", re.I)


def portal_link(url: str) -> str | None:
    """Steht auf einer Karriereseite ein Link zur eigentlichen Stellenliste (Bewerberportal wie Workday oder
    eine Jobbörse der Firma), diesen zurückgeben. Sonst None. Nur HTML, ohne Browser."""
    if ATS_HOSTS.search(urlparse(url).netloc):
        return None  # ist schon ein Bewerberportal
    r = get(url)
    if r is None or r.status_code >= 400 or "html" not in r.headers.get("content-type", ""):
        return None
    soup = BeautifulSoup(r.text, "lxml")
    here = urlparse(r.url)
    best, best_score = None, 0
    for a in soup.find_all("a", href=True):
        href = urljoin(r.url, a["href"]).split("#")[0]
        p = urlparse(href)
        if p.scheme not in ("http", "https") or href.rstrip("/") == r.url.split("#")[0].rstrip("/"):
            continue
        text = a.get_text(" ", strip=True)[:80]
        on_ats = bool(ATS_HOSTS.search(p.netloc + p.path))
        job_path = bool(JOB_PATH.match(p.path))
        listing = bool(PORTAL_TEXT.search(text)) or job_path
        same_site = p.netloc.split(".")[-2:] == here.netloc.split(".")[-2:]
        score = (3 if on_ats else 0) + (2 if listing else 0) + (1 if on_ats and listing else 0)
        if not on_ats and not (listing and same_site):
            continue
        if not on_ats and p.netloc == here.netloc and not job_path and                 not p.path.rstrip("/").startswith(here.path.rstrip("/")):
            continue  # Link irgendwohin auf derselben Seite: nur Unterseiten der Karriereseite (z. B. /career/jobs)
            #           oder eine eigene Stellenübersicht wie /jobs/ oder /de/stellenangebote/
        if score > best_score:
            best, best_score = href, score
    return best if best and public_url(best) else None


# Seiten, die nach Karriere aussehen, aber keine Stellenliste sind (z. B. Studienbewerbung an Hochschulen)
NOT_CAREERS = re.compile(r"/(studium|studieren|study|studies|studiengang|studiengaenge|studiengänge|admissions?|"
                         r"zulassung|studienbewerbung|bewerbung-studium)(/|$|\?|#)", re.I)


def not_careers(url: str | None) -> bool:
    return bool(url) and bool(NOT_CAREERS.search(urlparse(url).path + "/"))


def board_root(url: str | None) -> str | None:
    """Link auf eine einzelne Anzeige in einem Bewerbersystem auf dessen Stellenübersicht kürzen.
    Einzelne Anzeigen verschwinden, wenn die Stelle besetzt ist; die Übersicht bleibt."""
    if not url:
        return url
    u = urlparse(url)
    host, parts = u.netloc.lower(), [p for p in u.path.split("/") if p]
    base = f"{u.scheme or 'https'}://{u.netloc}"
    if host.endswith((".jobs.personio.de", ".jobs.personio.com")) and parts[:1] == ["job"]:
        return base + "/"
    if host.endswith("greenhouse.io") and len(parts) >= 3 and parts[1] == "jobs":
        return f"{base}/{parts[0]}"
    if host in ("jobs.lever.co", "jobs.eu.lever.co", "jobs.ashbyhq.com") and len(parts) >= 2:
        return f"{base}/{parts[0]}"
    if host.endswith(".recruitee.com") and parts[:1] == ["o"]:
        return base + "/"
    if host.endswith("join.com") and len(parts) >= 3 and parts[0] == "companies" and parts[2] == "jobs":
        return f"{base}/companies/{parts[1]}"
    return url


def check_careers(url: str) -> tuple[bool, str]:
    """(erreichbar und sieht nach Stellen aus, Hinweis)."""
    if not_careers(url):
        return False, "Seite zur Studienbewerbung, keine Stellenliste"
    try:
        r = get(url, timeout=20)
    except ValueError:
        return False, "Adresse nicht erlaubt"
    except Exception as e:  # noqa: BLE001
        return False, f"nicht erreichbar ({type(e).__name__})"
    if r.status_code >= 400:
        # manche Seiten sperren einfache Abrufe, im Browser gehen sie trotzdem
        if r.status_code in (401, 403, 429):
            return True, f"Seite schützt sich vor Abrufen (HTTP {r.status_code}), wird im Browser gelesen"
        return False, f"HTTP {r.status_code}"
    if ATS_HOSTS.search(r.url) or JOB_WORDS.search(r.text[:300000]):
        return True, ""
    return True, "Seite erreichbar, Stellen werden im Browser gesucht"


if __name__ == "__main__":  # kleiner Selbsttest: python scan/discover.py "Firma" [Webseite]
    import sys
    t0 = time.time()
    name = sys.argv[1] if len(sys.argv) > 1 else "Siemens"
    site = sys.argv[2] if len(sys.argv) > 2 else guess_website(name)
    print("Webseite:", site)
    if site:
        print("Karriere/Logo:", find_careers(site))
    print(f"{time.time() - t0:.1f}s")
