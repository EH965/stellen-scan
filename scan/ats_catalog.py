"""Karriereseiten deutschlandweit entdecken, ohne KI und ohne Kosten.

Bewerbersysteme wie Personio, Ashby, Greenhouse, Lever, SmartRecruiters und Recruitee haben je Firma eine öffentliche
Stellenübersicht unter einer festen Adresse (firma.jobs.personio.de, jobs.ashbyhq.com/firma, ...). Das freie
Webarchiv Common Crawl (index.commoncrawl.org) führt alle Adressen, die es monatlich besucht hat. Daraus ergeben sich
Tausende Stellenübersichten. Jede wird einmal gelesen; Firmen mit Stellen in Deutschland kommen in den Katalog
(employers), ihre Stellen in die Datenbank. Danach liest der zentrale Abruf sie täglich mit.

Ablauf:
  collect(): Adressen aus Common Crawl holen und als Kandidaten speichern (ats_candidates)
  check():   ungeprüfte Kandidaten lesen, deutsche Firmen anlegen
"""
from __future__ import annotations

import html
import json
import re
import time
import urllib.request
from collections import Counter
from urllib.parse import urlparse

import requests

CC_INFO = "https://index.commoncrawl.org/collinfo.json"
UA = {"User-Agent": "stellen-scan-katalog/1.0 (Karriereseiten-Verzeichnis)"}

# Muster im Common-Crawl-Index -> (Art, Stellenübersicht aus einer gefundenen Adresse)
def _host_root(u):
    p = urlparse(u)
    host = p.netloc.lower().split(":")[0]
    if host.startswith("www.") or host.count(".") < 2:
        return None
    return f"https://{host}/"


def _path_root(u, min_len=2):
    p = urlparse(u)
    seg = [s for s in p.path.split("/") if s]
    if not seg or len(seg[0]) < min_len or seg[0].lower() in {"embed", "api", "v0", "v1", "static", "assets", "favicon.ico", "robots.txt"}:
        return None
    return f"https://{p.netloc.lower().split(':')[0]}/{seg[0]}"


PATTERNS = [
    ("*.jobs.personio.de", "personio", _host_root),
    ("*.jobs.personio.com", "personio", _host_root),
    ("jobs.ashbyhq.com/*", "ashby", _path_root),
    ("boards.greenhouse.io/*", "greenhouse", _path_root),
    ("job-boards.greenhouse.io/*", "greenhouse", _path_root),
    ("job-boards.eu.greenhouse.io/*", "greenhouse", _path_root),
    ("jobs.lever.co/*", "lever", _path_root),
    ("jobs.eu.lever.co/*", "lever", _path_root),
    ("jobs.smartrecruiters.com/*", "smartrecruiters", _path_root),
    ("*.recruitee.com", "recruitee", _host_root),
]
SKIP_HOSTS = re.compile(r"^(www|api|app|jobs|careers|help|support|status|blog|docs)\.", re.I)

# Grobe Vorprüfung (große deutsche Städte); die eigentliche Erkennung übernimmt Places
GERMAN = re.compile(
    r"deutschland|germany|\bgerman\b|\bDEU?\b|bayern|bavaria|baden-w|württemberg|nordrhein|north rhine|hessen|hesse|"
    r"niedersachsen|lower saxony|sachsen|saxony|thüringen|thuringia|brandenburg|schleswig|mecklenburg|rheinland|"
    r"saarland|munich|münchen|muenchen|cologne|köln|nuremberg|nürnberg|frankfurt|hanover|hannover|düsseldorf|"
    r"dusseldorf|duesseldorf|berlin|hamburg|stuttgart|leipzig|dresden|bremen|essen|dortmund|bonn|mannheim|karlsruhe|"
    r"heidelberg|augsburg|regensburg|ingolstadt|würzburg|wuerzburg|freiburg|ulm|münster|muenster|aachen|kiel|"
    r"lübeck|rostock|potsdam|erlangen|darmstadt|wiesbaden|mainz|bielefeld|bochum|wuppertal|braunschweig|"
    r"magdeburg|halle|kassel|osnabrück|oldenburg|jena|göttingen|paderborn|saarbrücken|koblenz|trier|"
    r"heilbronn|pforzheim|reutlingen|tübingen|konstanz|garching|ottobrunn|unterschleißheim|sindelfingen|"
    r"wolfsburg|gütersloh|ludwigshafen|offenbach|fürth|bamberg|bayreuth|passau|landshut|rosenheim|kempten", re.I)
FOREIGN = re.compile(r"\b(?:usa|us|united states|u\.s\.|latam|apac|americas|canada|united kingdom|\buk\b|london|india|france|paris|spain|"
                     r"poland|netherlands|amsterdam|switzerland|zürich|zurich|austria|österreich|schweiz|wien|vienna|graz|linz|"
                     r"salzburg|innsbruck|klagenfurt|basel|bern|genf|geneva|luzern|lausanne|st\. gallen|singapore|"
                     r"australia|brazil|mexico|japan|china|israel|ireland|dublin|portugal|lisbon|italy|sweden|"
                     r"denmark|norway|finland|czech|romania|ukraine|turkey|dubai|new york|san francisco|"
                     r"[A-Z][a-z]+, (?:CA|NY|TX|WA|MA|IL|FL|CO|GA|NC|VA|OR|PA|NJ|OH|MI|MN|AZ|UT))\b", re.I)  # \b: "Uslar" ist nicht "us"


def _get(url, timeout=120):
    for i in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return r.read().decode("utf-8", "replace")
        except Exception:  # noqa: BLE001 - Common Crawl drosselt gelegentlich (503)
            time.sleep(4 * (i + 1))
    return ""


def indexes(n=3) -> list[str]:
    """Die n neuesten monatlichen Indizes von Common Crawl."""
    try:
        return [c["cdx-api"] for c in json.loads(_get(CC_INFO))[:n]]
    except ValueError:
        return []


def collect(n_indexes=3, log=print, on_pattern=None) -> dict[str, str]:
    """Stellenübersichten aus Common Crawl: url -> Art. on_pattern bekommt nach jedem Muster die neuen Adressen
    (zum Zwischenspeichern: Common Crawl antwortet oft langsam oder mit 502/504)."""
    found: dict[str, str] = {}
    for api in indexes(n_indexes):
        for pat, kind, root in PATTERNS:
            try:
                pages = json.loads(_get(f"{api}?url={pat}&showNumPages=true") or "{}").get("pages", 0)
            except ValueError:
                pages = 0
            before = len(found)
            for page in range(pages):
                for line in _get(f"{api}?url={pat}&output=json&fl=url&page={page}").splitlines():
                    try:
                        u = json.loads(line)["url"]
                    except (ValueError, KeyError):
                        continue
                    r = root(u)
                    if r and not (kind in ("personio", "recruitee") and SKIP_HOSTS.match(urlparse(r).netloc)):
                        found.setdefault(r, kind)
                time.sleep(1)  # höflich: höchstens eine Anfrage pro Sekunde
            log(f"  {api.rsplit('/', 1)[-1]} {pat}: {len(found) - before} neu")
            if on_pattern and len(found) > before:
                on_pattern(dict(list(found.items())[before:]))
    return found


GENERIC = re.compile(r"(?i)^(remote|hybrid|homeoffice|home office|deutschlandweit|bundesweit|germany|deutschland|"
                     r"europe|europa|emea|dach|worldwide|global|anywhere|office|hq|headquarters|campus|zentrale)$")
OFFICE_WORDS = re.compile(r"(?i)\b(office|büro|buero|standort|hq|headquarters|campus|zentrale|hauptsitz|niederlassung|hauptverwaltung|filiale|geschäftsstelle|geschaeftsstelle|quartier|werk)\b")


# Ländercode hinter dem Ort ("Brest, fr", "Riyadh, sa"); Kürzel deutscher Länder ("Berlin, BE", "Halle, ST") zählen nicht
COUNTRY_CODE = re.compile(r",\s*([a-z]{2,3})\s*(?:,|<|$)", re.I)
GERMAN_CODES = {"de", "deu", "ger", "bw", "by", "be", "bb", "hb", "hh", "he", "mv", "ni", "nw", "nrw", "rp", "sl", "sn",
                "st", "sh", "th"}
GERMAN_HINT = re.compile(r"(?i)\b\d{5}\b|,\s*(de|deu)\b|deutschland|germany")


def foreign_code(loc: str) -> bool:
    return any(c.lower() not in GERMAN_CODES for c in COUNTRY_CODE.findall(loc or ""))


class Places:
    """Ortsangaben von Stellen in deutsche Koordinaten umrechnen: zuerst der Zwischenspeicher geo_places (Schlüssel
    wie saas.place_key, lat leer = in Deutschland nicht gefunden), dann Nominatim mit countrycodes=de, höchstens eine
    Anfrage pro Sekunde und höchstens `budget` Anfragen je Lauf. Orte im Ausland gelten als nicht deutsch."""

    def __init__(self, cache: dict, keys_fn, geocode_fn, budget: int = 3000, offline=None, ok_fn=None):
        self.cache, self.keys, self.geocode, self.budget = cache, keys_fn, geocode_fn, budget
        self.offline = offline  # Ortsliste ohne Online-Dienst (orte.lookup), vor Nominatim gefragt
        self.ok_fn = ok_fn      # hat die letzte Online-Suche fehlerfrei geantwortet? Dann ist "nicht gefunden" echt
        self.fresh: list[dict] = []

    def where(self, location: str):
        loc = (location or "").strip()
        if not loc:
            return None
        if (FOREIGN.search(loc) or foreign_code(loc)) and not re.search(r"(?i)deutschland|germany", loc):
            return None
        sure = bool(GERMAN_HINT.search(loc))
        for k in self.keys(OFFICE_WORDS.sub(" ", loc)):
            k = re.sub(r"^de[_ -]+", "", k).strip(" -_")
            if len(k) < 3 or GENERIC.match(k):
                continue
            if k not in self.cache and self.offline:
                pos = self.offline(k, sure)
                if pos:
                    self.cache[k] = pos
            if k not in self.cache:
                if self.budget <= 0:
                    continue
                self.budget -= 1
                pos = self.geocode(k)
                if not pos and re.search(r"\s(bei|b\.|near)\s", k):  # "Ruderting bei Passau"
                    pos = self.geocode(re.split(r"\s(?:bei|b\.|near)\s", k)[0])
                self.cache[k] = pos
                if pos:
                    self.fresh.append({"name": k, "lat": pos[0], "lon": pos[1]})
                elif self.ok_fn and self.ok_fn():  # "nicht gefunden" nur merken, wenn es keine Störung war
                    self.fresh.append({"name": k, "lat": None, "lon": None})
            if self.cache[k]:
                return self.cache[k], k
        return None

    def is_german(self, location: str) -> bool:
        return bool(self.where(location)) or bool(re.search(r"(?i)deutschland|germany", location or "")
                                                   and not FOREIGN.search(location or ""))


def main_place(places: Places, locations: list[str]):
    """Häufigster deutscher Ort der Stellen: ((lat, lon), ortsname) oder None."""
    count, where = Counter(), {}
    for loc in locations:
        w = places.where(loc)
        if w:
            count[w[1]] += 1
            where[w[1]] = w
    if not count:
        return None
    return where[count.most_common(1)[0][0]]


TITLE_NOISE = re.compile(r"(?i)\b(jobs?|karriere|career[s]?|stellenangebote|stellenanzeigen|offene stellen|"
                         r"open positions|work(ing)? (at|with)|arbeiten bei|join|bei|at|personio|ashby|greenhouse|"
                         r"lever|smartrecruiters|recruitee|current openings|vacancies|home)\b")


def company_name(url: str, kind: str) -> str:
    """Firmenname aus dem Seitentitel der Stellenübersicht, sonst aus der Adresse."""
    slug = (urlparse(url).netloc.split(".")[0] if kind in ("personio", "recruitee")
            else urlparse(url).path.strip("/").split("/")[0])
    name = ""
    try:
        if kind == "greenhouse":
            name = requests.get(f"https://boards-api.greenhouse.io/v1/boards/{slug}", headers=UA, timeout=20).json().get("name") or ""
        else:
            r = requests.get(url, headers=UA, timeout=20)
            m = re.search(r"<title[^>]*>(.*?)</title>", r.text[:200000], re.S | re.I)
            if m:
                name = html.unescape(m.group(1))
    except Exception:  # noqa: BLE001
        name = ""
    parts = [p.strip() for p in re.split(r"\s+[|–—-]\s+|:\s+", name) if p.strip()]
    parts = [TITLE_NOISE.sub("", p).strip(" -|·,") for p in parts]
    parts = [p for p in parts if len(p) >= 2]
    if parts:
        return re.sub(r"\s{2,}", " ", parts[0])[:120]
    words = re.split(r"[-_]+", slug)
    fixed = {"gmbh": "GmbH", "ag": "AG", "se": "SE", "kg": "KG", "ug": "UG", "co": "Co.", "mbh": "mbH"}
    return " ".join(fixed.get(w.lower(), w[:1].upper() + w[1:]) for w in words if w)[:120] or slug
