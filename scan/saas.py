"""Stellen-Scan für die Webseite: viele Nutzer, Startscan mit Live-Firmenliste und regelmäßige Läufe.

Der persönliche Scan (main.py) bleibt unverändert. Dieses Skript arbeitet auf dem Schema
aus web/supabase/schema.sql (eigenes Supabase-Projekt).

Aufruf:
  python scan/saas.py worker                # wartet auf Startscans und arbeitet sie sofort ab (lokal: npm run dev)
  python scan/saas.py worker --regular      # dazu stündlich die fälligen Abonnenten prüfen
  python scan/saas.py start                 # wartende Startscans einmal abarbeiten
  python scan/saas.py start --scan-id ID    # genau diesen Startscan
  python scan/saas.py run                   # Startscans + alle fälligen Nutzer (Karriereseiten, Mails)
  python scan/saas.py run --dry-run         # nichts speichern, keine Mail
  python scan/saas.py probe --location Neubiberg --roles "Konstrukteur" [--limit 15] [--industries "…" --ai]
                                            # Firmensuche ohne Datenbank ausprobieren

Umgebung: SAAS_SUPABASE_URL, SAAS_SUPABASE_SERVICE_KEY, RESEND_API_KEY, OPENAI_API_KEY oder ANTHROPIC_API_KEY (optional),
          SAAS_MAIL_FROM (z. B. "Stellen-Scan <scan@deine-domain.de>"), SITE_URL.
Fehlt etwas, liest das Skript web/.env.local (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, …).
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import threading
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote, unquote, urlparse

import requests

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).parent))


def load_env():
    """Werte aus web/.env.local übernehmen, wenn sie nicht schon gesetzt sind."""
    f = ROOT / "web" / ".env.local"
    if not f.exists():
        return
    vals = {}
    for line in f.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            v = v.split(" #")[0].strip().strip('"').strip("'")
            if v:
                vals[k.strip()] = v
    mapping = {"SAAS_SUPABASE_URL": "NEXT_PUBLIC_SUPABASE_URL", "SAAS_SUPABASE_SERVICE_KEY": "SUPABASE_SERVICE_ROLE_KEY",
               "SITE_URL": "NEXT_PUBLIC_SITE_URL"}
    for k, v in vals.items():
        os.environ.setdefault(k, v)
    for target, source in mapping.items():
        if source in vals:
            os.environ.setdefault(target, vals[source])


load_env()

import ai  # noqa: E402
import config as C  # noqa: E402
import discover as D  # noqa: E402
import exa_search as exa  # noqa: E402
import orte  # noqa: E402
from db import DB, _send, norm_title  # noqa: E402
import sources  # noqa: E402
from sources import (Job, arbeitsagentur_company, arbeitsagentur_search, detect, fetch_company,  # noqa: E402
                     fetch_company_isolated, fetch_text)
from mail import SITE, mail_html  # noqa: E402

SITE = os.environ.get("SITE_URL", "https://stellen-scan.site").rstrip("/")
MAIL_FROM = os.environ.get("SAAS_MAIL_FROM", "Stellen-Scan <info@stellen-scan.site>")
MAIL_MAX = 15  # so viele Stellen stehen höchstens in einer regelmäßigen Mail, der Rest im Dashboard
SCHEDULE_TEXT = {"daily": "montags bis freitags", "every3": "dienstags und freitags", "weekly": "freitags"}
SCAN_HOUR = 18            # Prüfungen um 18 Uhr deutscher Zeit
SCAN_DAYS = {"daily": {0, 1, 2, 3, 4},   # unter der Woche
             "every3": {1, 4},           # zweimal pro Woche: dienstags und freitags (Schlüssel aus alter Zeit)
             "weekly": {4}}              # freitags
ACTIVE = {"active", "trialing"}
MAX_ROLES = 16            # Rollen (mit ähnlichen Jobtiteln) je Profil, die bei der Arbeitsagentur gesucht werden
AA_PAGES = 3              # Seiten à 100 Treffer je Rolle im Startscan
MAX_AGE_MAIL_DAYS = 14    # ältere Stellen (mit Datum) werden nicht mehr gemailt; sources.EARLY_AGE_DAYS muss größer sein
NEW_DAYS = 30             # nur Stellen, die höchstens so alt sind, gelten im Dashboard als "neu"
MAX_EMPLOYERS = int(os.environ.get("SCAN_MAX_EMPLOYERS", 300))      # Firmen je Startscan
START_SEARCHES = int(os.environ.get("SCAN_START_SEARCHES", 5))  # KI-Websuchen je Startscan, zusammen (je 1 Cent)
ROLE_SEARCHES = 2         # davon für die Suche vom Beruf aus, wenn auch Branchen recherchiert werden; je Zusatzort 1
RECHECK_MAX = 50          # so viele noch ungelesene Anzeigen liest die KI nach dem Startscan (oberste Treffer zuerst)
STORED_MAX = 150          # Firmen mit passenden gespeicherten Stellen je Startscan
STORED_DAYS = 3           # gespeicherte Stellen zählen, wenn der zentrale Abruf sie so kürzlich noch gesehen hat
CATALOG_DAYS = 30         # so lange gilt die Recherche einer Branche in einer Region als aktuell
TOP_FILE = Path(__file__).resolve().parent / "top_arbeitgeber.csv"
BROWSER_WORKERS = int(os.environ.get("SCAN_BROWSER_WORKERS", 4))
FRESH_HOURS = float(os.environ.get("SCAN_FRESH_HOURS", 24))  # so alt darf eine gelesene Karriereseite im Startscan sein
RUN_FRESH_HOURS = 30      # Abendlauf: Seiten aus dem zentralen Abruf (täglich ab 10 Uhr) aus der Datenbank nehmen,
                          # nicht noch einmal lesen; 30 h, damit auch ein Abruf vom Vortag zählt, wenn heute einer ausfällt
WEEKLY_SEARCHES = int(os.environ.get("SCAN_WEEKLY_SEARCHES", 3))  # KI-Websuchen je Profil und Woche nach neuen Firmen
WEEKLY_DAYS = 7
CRAWL_MIN_HOURS = 8       # zentraler Abruf: Seiten, die jünger sind, liest er nicht noch einmal (Wiederanlauf)
DRY = False


def now() -> datetime:
    return datetime.now(timezone.utc)


def has_browser() -> bool:
    try:
        import playwright  # noqa: F401
        return True
    except ImportError:
        return False


# ---------------------------------------------------------------- Abgleich mit dem Profil

ENTRY_LEVEL = re.compile(
    r"werkstudent|working student|studentische|praktik|\bintern\b|internship|thesis|abschlussarbeit|"
    r"masterarbeit|bachelorarbeit|ausbildung|azubi|auszubildend|duales studium|dual study|trainee|"
    r"ferienjob|minijob|aushilfe|doktorand|\bphd\b",
    re.I,
)
# Stellen für Studierende und den Einstieg, die man im Profil einzeln wählen kann. Reihenfolge zählt:
# "Praktikum mit anschließender Abschlussarbeit" ist eine Abschlussarbeit.
ENTRY_KINDS = [
    ("abschlussarbeit", re.compile(r"thesis|abschlussarbeit|masterarbeit|bachelorarbeit|diplomarbeit", re.I)),
    ("werkstudent", re.compile(r"werkstudent|working student|studentische|student assistant|studentenjob", re.I)),
    ("praktikum", re.compile(r"praktik|\bintern\b|internship", re.I)),
    ("trainee", re.compile(r"trainee|graduate program|absolventenprogramm", re.I)),
]
ALL_ENTRY = [k for k, _ in ENTRY_KINDS]


def entry_kind(title: str) -> str | None:
    """'werkstudent', 'praktikum', 'abschlussarbeit', 'trainee', 'andere' (Ausbildung, Minijob, Promotion …)
    oder None für eine reguläre Stelle."""
    for kind, rx in ENTRY_KINDS:
        if rx.search(title or ""):
            return kind
    return "andere" if ENTRY_LEVEL.search(title or "") else None


def entry_kinds(profile: dict) -> list[str]:
    return [k for k in (profile.get("entry_kinds") or []) if k in ALL_ENTRY]


SENIOR =re.compile(r"senior|\bsr\.?\b|\blead\b|leitung|leiter|head of|principal|director|direktor|chief|"
                    r"teamlead|expert|experte|architekt|staff\b", re.I)
MANAGER = re.compile(r"\blead\b|leitung|leiter|head of|principal|director|direktor|chief|bereichsleit|abteilungsleit", re.I)
JUNIOR = re.compile(r"junior|\bjr\.?\b|berufseinsteiger|einsteiger|absolvent|graduate|entry level", re.I)
STOP = {"und", "oder", "der", "die", "das", "für", "fuer", "in", "im", "mit", "von", "the", "and", "of", "for",
        "m", "w", "d", "gn", "all", "genders"}
# Größere Orte, die in Titeln oder Ortsangaben vorkommen und klar außerhalb des Umkreises liegen können.
# Nur wenn im Text kein naher Ort steht, gilt die Stelle als fern (z. B. "... Full-time Barcelona").
FAR_CITY = re.compile(
    r"\b(berlin|hamburg|köln|koeln|cologne|frankfurt|stuttgart|düsseldorf|duesseldorf|dortmund|leipzig|bremen|"
    r"dresden|hannover|hanover|nürnberg|nuernberg|nuremberg|duisburg|bochum|wuppertal|bielefeld|bonn|münster|"
    r"mannheim|karlsruhe|augsburg|wiesbaden|kiel|aachen|braunschweig|chemnitz|magdeburg|freiburg|mainz|rostock|"
    r"kassel|ulm|regensburg|ingolstadt|würzburg|wuerzburg|friedrichshafen|immenstaad|darmstadt|heidelberg|jena|"
    r"erlangen|wolfsburg|dessau|offenbach|lemwerder|manching|donauwörth|unterlüß|unterluess|bremerhaven|"
    r"toulouse|paris|london|madrid|barcelona|getafe|sevilla|seville|lisbon|lissabon|porto|amsterdam|rotterdam|"
    r"eindhoven|brussels|brüssel|wien|vienna|linz|graz|salzburg|zürich|zurich|basel|bern|genf|geneva|lausanne|"
    r"mailand|milan|milano|turin|torino|warschau|warsaw|prag|prague|budapest|bukarest|bucharest|krakau|krakow|"
    r"stockholm|göteborg|gothenburg|kopenhagen|copenhagen|oslo|helsinki|dublin|bristol|manchester|edinburgh|"
    r"lyon|marseille|bordeaux|tallinn|riga|vilnius|new york|san francisco|seattle|boston|austin|toronto|"
    r"washington|montreal|bangalore|bengaluru|pune|hyderabad|chennai|shanghai|beijing|tokyo|singapore|sydney|tel aviv|dubai)\b",
    re.I)


def norm_name(name: str) -> str:
    n = name.lower()
    n = re.sub(r"\b(gmbh|ag|se|kg|kgaa|mbh|co|ug|ohg|e\.?v\.?|inc|ltd|haftungsbeschränkt)\b\.?", " ", n)
    n = re.sub(r"[^a-z0-9äöüß]+", " ", n)
    return re.sub(r"\s+", " ", n).strip()


def _stem(w: str) -> str:
    return w[: max(5, len(w) - 2)] if len(w) > 6 else w


def role_terms(role: str) -> list[str]:
    return [_stem(w) for w in norm_title(role).split() if len(w) >= 3 and w not in STOP]


# Ein unspezifischer Beruf wird durch die anderen ausdrücklich gewählten Rollen konkretisiert.
# Nicht aus KI-Varianten ableiten: diese können selbst zu breit geraten sein.
SPORT_ROLE = re.compile(r"sportwissenschaft|sportanalys|sporttherap|bewegungstherap|sports? scien|sports? analy|sports? therap")
GENERIC_THERAPY = re.compile(r"(?:therapeut(?:in)?|therapeuten|therapist|therapie)")
OTHER_THERAPY = tuple(re.compile(p) for p in (
    r"ergotherap|occupational therap", r"physiotherap|physical therap", r"logopäd|logopaed|sprachtherap|speech therap",
    r"psychotherap", r"podolog", r"atemtherap",
))


def sports_profile(roles: list[str]) -> bool:
    return any(SPORT_ROLE.search(norm_title(r)) for r in roles)


def role_context(roles: list[str]) -> list[str]:
    if not sports_profile(roles):
        return roles
    return list(dict.fromkeys("Sporttherapeut" if GENERIC_THERAPY.fullmatch(norm_title(r)) else r for r in roles))


def unrelated_therapy(title: str, roles: list[str]) -> bool:
    """Bei Sportprofilen keine anderen therapeutischen Berufe, außer ausdrücklich gesucht oder als Alternative genannt."""
    t = norm_title(title)
    if not sports_profile(roles) or SPORT_ROLE.search(t) or re.search(r"sport und gymnastik|sport gymnastik", t):
        return False
    explicit = " ".join(norm_title(r) for r in roles)
    return any(p.search(t) and not p.search(explicit) for p in OTHER_THERAPY)


def role_variants(profile: dict, key: str = "role_variants") -> list[str]:
    roles = profile.get("roles") or []
    variants = [r for r in profile.get(key) or [] if not (
        unrelated_therapy(r, roles) or (sports_profile(roles) and GENERIC_THERAPY.fullmatch(norm_title(r))))]
    # Häufige, fachlich benachbarte Ausschreibungstitel auch bei alten/gecachten Suchplänen abdecken.
    if key == "role_variants" and any("sportwissenschaft" in norm_title(r) or "sport science" in norm_title(r)
                                      for r in roles):
        variants = ["Sporttherapeut", "Bewegungstherapeut", "Trainingswissenschaft", "Leistungsdiagnostik",
                    "Sport- und Gymnastiklehrer"] + variants
    requested = {norm_title(r) for r in role_context(roles)}
    return list(dict.fromkeys(r for r in variants if norm_title(r) not in requested))


def matching_profile(profile: dict) -> dict:
    return {**profile, "roles": role_context(profile.get("roles") or []),
            "role_variants": role_variants(profile), "search_terms": role_variants(profile, "search_terms")}


LEVELS = ["0-3", "3-5", "5-10", "10+"]


def experience_ok(title: str, levels: list[str] | None) -> bool:
    """levels: welche verlangte Berufserfahrung die Stellen haben dürfen (Mehrfachauswahl)."""
    idx = [LEVELS.index(x) for x in (levels or []) if x in LEVELS]
    if not idx:
        return True
    lo, hi = min(idx), max(idx)
    if hi == 0 and SENIOR.search(title):    # nur 0-3 Jahre: keine Senior-, Lead- oder Leitungsstellen
        return False
    if hi <= 1 and MANAGER.search(title):   # höchstens 5 Jahre: keine Leitungsstellen
        return False
    if lo >= 2 and JUNIOR.search(title):    # erst ab 5 Jahren: keine Junior- und Einstiegsstellen
        return False
    return True


MAX_YEARS = {"0-3": 3, "3-5": 5, "5-10": 10, "10+": 99}


def years_ok(years: int | None, levels: list[str] | None) -> bool:
    """Verlangt die Anzeige mehr Jahre Berufserfahrung, als die gewählten Stufen erlauben? Unbekannt (-1) passt."""
    caps = [MAX_YEARS[x] for x in (levels or []) if x in MAX_YEARS]
    return years is None or years < 0 or not caps or years <= max(caps)


def title_blocked(title: str, profile: dict) -> bool:
    """Schließt der Titel die Stelle aus (Einstieg/Praktikum, falsche Erfahrungsstufe, Ausschlusswörter)?"""
    t = norm_title(title)
    roles = profile.get("roles") or []
    if unrelated_therapy(title, roles):
        return True
    kinds, kind = entry_kinds(profile), entry_kind(title)
    if any(ENTRY_LEVEL.search(r) for r in roles):
        pass  # die Rolle selbst ist eine Einstiegsstelle ("Werkstudent Konstruktion"): danach nicht filtern
    elif kind:
        if kind not in kinds:
            return True
    elif kinds and not profile.get("experience_levels"):
        return True  # nur Werkstudent, Praktikum … gewählt: keine regulären Stellen
    elif not experience_ok(title, profile.get("experience_levels")):
        return True
    for ex in profile.get("exclude_terms") or []:
        e = norm_title(ex)
        if e and e in t:
            return True
    return False


def title_score(title: str, profile: dict) -> int:
    """3 = exakter Titel, 2 = ausdrückliche Rolle, 1 = verwandter Titel; 0 = semantisch prüfen."""
    if title_blocked(title, profile):
        return 0
    t = norm_title(title)
    roles = role_context(profile.get("roles") or [])
    def matches(role):
        # Einzelne allgemeine Berufsbezeichnungen nicht als Teil fremder zusammengesetzter Berufe werten.
        if GENERIC_THERAPY.fullmatch(norm_title(role)):
            return bool(re.search(r"\btherapeut(?:in|en)?\b|\btherapist\b|\btherapie\b", t))
        terms = role_terms(role)
        return bool(terms) and all(term in t for term in terms)
    if any(norm_title(r) == t for r in roles):
        return 3
    if any(matches(r) for r in roles):
        return 2
    return int(any(matches(r) for r in role_variants(profile)))


REMOTE_PLACE = re.compile(r"remote|homeoffice|home office|home-office|mobiles arbeiten|deutschlandweit|bundesweit",
                          re.I)
REMOTE_HERE = re.compile(r"germany|deutschland|\bdach\b|emea|europe|europa", re.I)
MANY_PLACES = re.compile(r"multiple locations|various locations|several locations|mehrere standorte|"
                         r"verschiedene standorte|diverse standorte|alle standorte", re.I)
URL_PLZ = re.compile(r"/job/[^/]+-(\d{5})/\d+/?$")  # SuccessFactors: /job/Münster-Titel-48165/1466918933/
URL_PLACE = re.compile(r"/job/([^/,]{3,40}),-[A-Za-z]{2,3}-\(([A-Z]{2})\)-")  # /job/Heidenheim,-BW-(DE)-Titel/123/


def job_location(job: Job) -> str:
    """Ortsangabe der Stelle; fehlt sie, die Postleitzahl aus der Adresse der Anzeige (SuccessFactors-Seiten wie
    jobs.fraunhofer.de nennen den Ort in der Liste nicht, aber in jeder Anzeigenadresse)."""
    loc = (job.location or "").strip()
    if not loc and job.url:
        m = URL_PLZ.search(unquote(job.url))
        if m:
            loc = m.group(1)
        m = None if loc else URL_PLACE.search(unquote(job.url))
        if m:
            loc = f"{m.group(1).replace('-', ' ')}, {m.group(2)}"
    return loc


_CENTERS: dict = {}
_NAMES: dict = {}


def _place_names(places: dict):
    """Ein Suchmuster für alle Orte im Umkreis (ganze Wörter), einmal je Ortsliste gebaut."""
    hit = _NAMES.get(id(places))
    if hit and hit[0] is places and hit[1] == len(places):
        return hit[2]
    words = sorted((n for n in places if len(n) > 2 and not n.isdigit()), key=len, reverse=True)
    rx = re.compile(r"(?<![\wäöüß])(" + "|".join(map(re.escape, words)) + r")(?![\wäöüß])") if words else None
    _NAMES[id(places)] = (places, len(places), rx)
    return rx


def search_centers(profile: dict) -> list[tuple[float, float]]:
    key = (profile.get("lat"), profile.get("lon"), profile.get("location"),
           json.dumps(profile.get("extra_locations") or [], sort_keys=True, default=str))
    if key not in _CENTERS:
        _CENTERS[key] = [s["center"] for s in profile_sites(profile) if s["center"]]
    return _CENTERS[key]


def _near_verdict(cands: list, profile: dict) -> str | None:
    """'ok', 'grenzfall' oder 'fern' für Orte mit Koordinaten (der nächste zählt); None ohne Suchort."""
    centers = search_centers(profile)
    if not centers or not cands:
        return None
    radius = profile.get("radius_km") or 25
    near = min(D.km_between(c, p) for c in centers for p in cands)
    return "ok" if near <= radius else "grenzfall" if near <= radius * 1.15 + FAR_SLACK_KM else "fern"


def place_check(job: Job, profile: dict, places: dict, employer_city: str | None,
                spread: bool = False) -> tuple[str, bool]:
    """(Urteil, sicher). Urteil 'ok', 'grenzfall', 'fern' oder 'unklar' (ohne Ort aus einer deutschlandweiten Liste);
    sicher: der Ort ist bekannt, nicht nur vermutet. Nennt die Anzeige einen Ort, zählt nur er: "Deutschland" oder "hybrid" daneben machen ihn nicht passend.
    Ohne Ort gilt der Firmensitz, außer die Liste der Firma reicht über ganz Deutschland (spread: Fraunhofer,
    Konzerne); dann entscheidet der Ort aus der Anzeige (drop_far), ohne ihn wird die Stelle nicht gezeigt."""
    radius = profile.get("radius_km") or 25
    raw = job_location(job)
    if far_in_text(f"{job.title} {raw}", profile, places, employer_city):
        return "fern", True
    km = job.extra.get("entfernung")
    if km is not None:
        try:
            km = float(km)
            return ("ok" if km <= radius else "grenzfall" if km <= radius * 1.15 else "fern"), True
        except (TypeError, ValueError):
            pass
    loc = MANY_PLACES.sub(" ", raw.lower())
    if REMOTE_PLACE.search(loc) and REMOTE_HERE.search(loc):  # "Remote - Germany, Austria, Poland", "EMEA - Remote"
        return "ok", False
    keys = [k for k in (re.sub(r"^[^\wäöüß]+|[^\wäöüß.)]+$", "", p) for part in place_keys(loc)
                        for p in re.split(r"\s*[•·]\s*", part)) if len(k) >= 3 and k not in orte.REGIONS]
    if not keys:  # kein Ort genannt: leer, nur "Deutschland", "hybrid" …
        if REMOTE_PLACE.search(loc):
            return "ok", False
        if spread:  # Konzern mit Stellen in ganz Deutschland: Ort erst aus der Anzeige (drop_far)
            return "unklar", False
        # Firmensitz: liegt er laut Ortsliste sicher fern (Verband in München, Suche in Karlsruhe), dann nicht
        home = _near_verdict(orte.candidates(place_key(employer_city)) or [], profile) if employer_city else None
        return ("fern" if home == "fern" else "ok"), False
    verdicts = []
    names = _place_names(places)
    for k in keys[:6]:
        v = _near_verdict(orte.candidates(k) or [], profile)
        if v:
            # Die Ortsliste kennt den Namen: Liegt keiner der gleichnamigen Orte nahe, auch die Stelle nicht. Die Liste
            # der Orte im Umkreis (aus der Jobbörse) kann dann ein gleichnamiges Dorf ohne Postleitzahl enthalten.
            verdicts.append((v, True))
            continue
        if employer_city and employer_city.lower() in k:
            return "ok", True
        known = [places[m] for m in names.findall(k)] if names else []
        known += [places[p] for p in re.findall(r"\b\d{5}\b", k) if p in places]
        if known:
            verdicts.append(("ok" if min(known) <= radius else "grenzfall", True))
        elif REMOTE_PLACE.search(k):
            verdicts.append(("ok", False))
        else:  # unbekannt: Ort im Ausland, Weiler, oder gar kein Ort ("Production, Operations & Quality")
            verdicts.append(("fern", False))
    for want in ("ok", "grenzfall"):
        hit = [s for v, s in verdicts if v == want]
        if hit:
            return want, any(hit)
    return "fern", any(s for _v, s in verdicts)


def place_status(job: Job, profile: dict, places: dict, employer_city: str | None, spread: bool = False) -> str:
    """'ok', 'grenzfall', 'unklar' oder 'fern' (siehe place_check)."""
    return place_check(job, profile, places, employer_city, spread)[0]


def far_in_text(text: str, profile: dict, places: dict, employer_city: str | None) -> bool:
    """Nennt der Text einen fernen Ort und keinen nahen? Nahe Orte: Wohnort, Ort der Firma, Orte im Umkreis."""
    low = text.lower()
    far = {m.group(1).lower() for m in FAR_CITY.finditer(low)}
    if not far:
        return False
    radius = profile.get("radius_km") or 25
    homes = {str(x).lower() for x in [profile.get("location")] + [(e or {}).get("name") for e in
                                                                 (profile.get("extra_locations") or [])] if x}
    near = {n for n, km in places.items() if len(n) > 2 and not n.isdigit() and km <= radius * 1.15}
    if employer_city:
        near.add(employer_city.lower())
    far = {f for f in far if not any(f in h for h in homes) and f not in near}
    if not far:
        return False
    return not any(re.search(r"\b" + re.escape(n) + r"\b", low) for n in near | homes)


def spread_lists(lists: dict, profile: dict, places: dict, cities: dict | None = None) -> set:
    """Stellenlisten (Schlüssel -> Stellen), die über den Umkreis hinaus reichen: mindestens zwei Stellen liegen
    sicher fern (Ort bekannt) und sie sind mindestens ein Fünftel der Stellen mit Ort. Stellen ohne Ort aus solchen
    Listen gelten nicht als am Firmensitz. Unbekannte Angaben (Abteilungen im Ortsfeld) zählen nicht als fern."""
    out = set()
    for key, jobs in lists.items():
        named = far = 0
        for j in jobs:
            if not place_keys(job_location(j)):
                continue
            named += 1
            v, sure = place_check(j, profile, places, (cities or {}).get(key))
            far += v == "fern" and sure
        if far >= 2 and far * 5 >= named:
            out.add(key)
    return out


def classify(job: Job, profile: dict, places: dict, employer_city: str | None, spread: bool = False):
    """(score, Hinweis) oder None, wenn die Stelle nicht passt. score 0: kein Suchwort im Titel, aber nicht
    ausgeschlossen und am richtigen Ort; ob sie passt, entscheidet judge(). spread: die Liste der Firma reicht über
    ganz Deutschland, eine Stelle ohne Ort liegt dann nicht sicher am Firmensitz."""
    agency = bool(C.AGENCY_PATTERN.search(job.company or ""))
    if agency and not profile.get("include_agencies"):
        return None
    if title_blocked(job.title, profile):
        return None
    sc = title_score(job.title, profile)
    where = place_status(job, profile, places, employer_city, spread)
    if where == "fern":
        return None
    if where == "unklar":  # Ort erst aus der Anzeige; ohne ihn lässt drop_far die Stelle weg. Je Person vermerkt:
        job.extra.setdefault("ort_unklar", set()).add(profile.get("user_id"))  # die Stellen teilen sich alle Nutzer
    notes =["Grenzfall Ort" if where == "grenzfall" else "", "über Personaldienstleister" if agency else ""]
    return sc, ", ".join(n for n in notes if n)


JUDGE_FLOOR = float(os.environ.get("SCAN_JUDGE_FLOOR", 0.40))  # darunter: Titel klar fern vom Profil, ohne KI aus
JUDGE_MAX = int(os.environ.get("SCAN_JUDGE_MAX", 1200))       # Stellen je Startscan, die die KI höchstens prüft
JUDGE_MAX_RUN = 1000      # dasselbe je regelmäßigem Lauf (nur neue Stellen; mehr als 300 nur an Tagen mit großen neuen Listen)
AI_CHUNK = 25             # Stellen je KI-Prüfung; in größeren Paketen urteilt das Modell schlechter


def closeness(profile: dict, cands: list) -> list[float]:
    """Wie nah jeder Titel nach Bedeutung an einer der Rollen liegt (0..1). Ohne Embeddings: 1 für alle."""
    roles = list(dict.fromkeys(role_context(profile.get("roles") or []) + role_variants(profile)))
    if not cands or not roles or not ai.can_embed():
        return [1.0] * len(cands)
    try:
        rv = ai.embed(roles)
        tv = ai.embed([j.title for j, _s, _n in cands])
    except Exception as e:  # noqa: BLE001
        print(f"  Abgleich nach Bedeutung übersprungen: {type(e).__name__}")
        return [1.0] * len(cands)
    return [max(ai.similarity(v, r) for r in rv) for v in tv]


FIELD_CHUNK = 40  # Stellen je KI-Aufruf beim Einordnen in Berufsfelder


def classify_postings(d: DB, jobs: list) -> dict[str, str]:
    """Berufsfeld je Stellen-URL. Jede Stelle wird einmal eingeordnet und das Feld in postings gespeichert, für
    alle Nutzer. Gibt url -> Feld zurück; fehlt eine URL, ist die Einordnung gescheitert."""
    jobs = list({j.url: j for j in jobs}.values())
    known = {}
    for r in get_in(d, "postings", "url", [j.url for j in jobs], "url,field", "&field=not.is.null"):
        known[r["url"]] = r["field"]
    todo = [j for j in jobs if j.url not in known]
    if not todo or not ai.enabled():
        return known
    chunks = [todo[i:i + FIELD_CHUNK] for i in range(0, len(todo), FIELD_CHUNK)]

    def run(chunk):
        items = [{"i": i, "title": j.title, "company": j.company} for i, j in enumerate(chunk)]
        for _ in range(2):
            try:
                return ai.classify_fields(items)
            except Exception as e:  # noqa: BLE001
                err = e
        print(f"  Einordnen in Felder übersprungen: {type(err).__name__}")
        return {}

    with ThreadPoolExecutor(max_workers=10) as ex:
        results = list(ex.map(run, chunks))
    rows, t = [], now().isoformat()
    for chunk, fields in zip(chunks, results):
        for i, j in enumerate(chunk):
            if i in fields:
                known[j.url] = fields[i]
                rows.append({"url": j.url, "company": j.company, "title": j.title, "field": fields[i],
                             "kind": entry_kind(j.title) or "regulär", "classified_at": t})
    if rows and not DRY:
        d.upsert("postings", rows, "url")
    print(f"  Berufsfelder: {len(rows)} Stellen neu eingeordnet, {len(jobs) - len(todo)} schon bekannt")
    return known


def ensure_fields(d: DB, uid: str, profile: dict):
    """Berufsfelder des Profils aus den Rollen ableiten, wenn noch keine gewählt sind (neu oder Rollen geändert)."""
    if profile.get("fields") or not ai.enabled():
        return
    try:
        profile["fields"] = ai.fields_for_roles(matching_profile(profile))
    except Exception as e:  # noqa: BLE001
        print(f"  Berufsfelder übersprungen: {type(e).__name__}")
        return
    print(f"  Berufsfelder: {len(profile['fields'])}")  # Protokolle sind öffentlich: keine Profilangaben
    if profile["fields"] and not DRY:
        d.patch("search_profiles", f"user_id=eq.{uid}", {"fields": profile["fields"]})


def read_details(d: DB, jobs: list, fetch: bool = True, max_new: int | None = None) -> dict[str, dict]:
    """Anzeigentext der Kandidaten lesen und daraus verlangte Jahre und einen Satz zur Tätigkeit ziehen. Einmal je
    Stelle für alle Nutzer, gespeichert in postings; unlesbare Seiten werden auch vermerkt und nicht erneut
    versucht. Gibt url -> {years, summary} zurück (nur für Stellen mit Ergebnis)."""
    jobs = list({j.url: j for j in jobs}.values())
    known: dict[str, dict] = {}
    for r in get_in(d, "postings", "url", [j.url for j in jobs], "url,req_years,summary", "&details_at=not.is.null"):
        known[r["url"]] = {"years": r["req_years"], "summary": r["summary"]}
    todo = [j for j in jobs if j.url not in known][:max_new]  # max_new: höchstens so viele neu lesen
    if not todo or not ai.enabled() or not fetch:  # fetch=False: Startscan, nichts live lesen
        return known

    def text(j):
        try:
            return fetch_text(j.url)
        except Exception:  # noqa: BLE001
            return ""

    with ThreadPoolExecutor(max_workers=8) as ex:
        texts = list(ex.map(text, todo))
    have = [(j, t) for j, t in zip(todo, texts) if t]

    def run(item):
        j, txt = item
        for _ in range(2):
            try:
                return ai.read_posting(j.title, txt)
            except Exception as e:  # noqa: BLE001
                err = e
        print(f"  Anzeige nicht gelesen: {type(err).__name__}")
        return None

    with ThreadPoolExecutor(max_workers=8) as ex:
        results = list(ex.map(run, have))
    rows, t, read = [], now().isoformat(), 0
    for (j, _txt), x in zip(have, results):
        if x is None:  # KI nicht erreichbar: nichts vermerken, beim nächsten Mal neu
            continue
        known[j.url] = x
        read += 1
        rows.append({"url": j.url, "company": j.company, "title": j.title, "req_years": x["years"],
                     "summary": x["summary"] or None, "details_at": t})
    for j, txt in zip(todo, texts):
        if not txt:
            rows.append({"url": j.url, "company": j.company, "title": j.title, "req_years": None, "summary": None,
                         "details_at": t})
    # Ort aus der Anzeige, wo die Liste keinen bestimmten hatte (leer, "Germany", Bundesland): Der allgemeine Leser von
    # Karriereseiten findet ihn selten, manchmal steht dort sogar ein Bereich ("Production, Operations & Quality")
    moved = []
    for (j, _txt), x in zip(have, results):
        if x and x.get("place") and not needs_place(x["place"]) and (needs_place(job_location(j))
                                                                     or j.source.startswith("Browser")):
            j.location = x["place"]
            moved.append({"url": j.url, "company": j.company, "title": j.title, "location": x["place"], "lat": None,
                          "lon": None})
    if rows and not DRY:
        d.upsert("postings", rows, "url")
        if moved:
            d.upsert("postings", moved, "url")  # Koordinaten neu berechnen lassen (locate)
    print(f"  Anzeigen: {read} neu gelesen, {len(todo) - len(have)} ohne lesbaren Text, "
          f"{len(jobs) - len(todo)} schon bekannt")
    return known


PLACE_NOISE = re.compile(r"\b(area|germany|deutschland|bavaria|bayern|oberbayern|baden-württemberg|hessen|remote|"
                         r"hybrid|homeoffice|home office|hauptsitz|standort|region|arbeitsort|kreis)\b|:", re.I)


def place_keys(location: str | None) -> list[str]:
    """Orte aus einer Ortsangabe, zum Umrechnen in Koordinaten: "Munich, Bavaria, Germany" -> ["munich"],
    "82110 Germering, Oberbayern" -> ["82110 germering"], "Karlsruhe, Germany, München" -> ["karlsruhe", "münchen"]."""
    out = []
    location = re.sub(r"<[^>]*>", " ", location or "")  # "Neckarsulm<br/>" aus Listen mit HTML im Ortsfeld
    for part in re.split(r";|\||/|,|\(|\)| und | or | oder |\s-\s", location):
        s = re.sub(r"\s+", " ", PLACE_NOISE.sub(" ", part)).strip().lower()[:80]
        s = re.sub(r"^(?:stadt|gemeinde)\s+(?=\S{3})", "", s)  # "Stadt Ulm" (nicht "Markt Schwaben": Ortsname)
        if len(s) >= 3 and s not in out:
            out.append(s)
    return out


def place_key(location: str | None) -> str:
    """Der erste Ort einer Ortsangabe (für die Karte)."""
    return (place_keys(location) or [""])[0]


def locate(d: DB, urls: list[str]) -> dict[str, tuple[float, float]]:
    """Koordinaten für die Karte, einmal je Stelle: der Ort der Stelle umgerechnet (Nominatim, gleichnamige Orte nahe
    der Firma bevorzugt, aber nicht bei Namen, die die Ortsliste mehrfach kennt; Ergebnisse in geo_places gemerkt),
    sonst für diesen Lauf der Standort der Firma (nicht gespeichert). Stellen aus der Jobbörse bringen sie schon mit.
    Gibt url -> (lat, lon) für alle Stellen mit Koordinaten zurück."""
    if DRY or not urls:
        return {}
    rows = get_in(d, "postings", "url", set(urls), "url,company,title,location,employer_id,lat,lon")
    pos = {r["url"]: (r["lat"], r["lon"]) for r in rows if r["lat"] is not None}
    rows = [r for r in rows if r["lat"] is None]
    if not rows:
        return pos
    firms = {e["id"]: e for e in get_in(d, "employers", "id", {r["employer_id"] for r in rows if r["employer_id"]},
                                         "id,lat,lon")}

    def near(r):
        e = firms.get(r["employer_id"]) or {}
        return (e["lat"], e["lon"]) if e.get("lat") is not None and e.get("lon") is not None else None

    def key(r):
        k, n = place_key(r["location"]), near(r)
        return f"{k}@{n[0]:.1f},{n[1]:.1f}" if k and n else k

    keys = {r["url"]: key(r) for r in rows}
    names = {k for k in keys.values() if k}
    cache = {g["name"]: g for g in get_in(d, "geo_places", "name", names | {f"welt:{k}" for k in names}, "name,lat,lon")}
    fresh = []
    for r in rows:
        k = keys[r["url"]]
        if k and k not in cache:
            # zuerst die Ortsliste (ohne Online-Dienst, eindeutige Orte), dann Nominatim: höchstens eine Anfrage/Sekunde
            # Die Ortsliste kennt den Namen, aber mehrfach ("Lindenberg"): nicht den Ort nahe der Firma raten lassen
            pk = place_key(r["location"])
            p = orte.lookup(pk) or (None if orte.candidates(pk) else D.geocode_cached(pk, near(r)))
            cache[k] = {"name": k, "lat": p[0] if p else None, "lon": p[1] if p else None}
            fresh.append(cache[k])
        # In Deutschland nicht gefunden: weltweit suchen. Ein Ort im Ausland ("San Antonio") darf nicht still den
        # Firmensitz bekommen, sonst sieht die Stelle aus, als läge sie im Umkreis.
        if k and cache[k].get("lat") is None and f"welt:{k}" not in cache and not orte.candidates(place_key(r["location"])):
            p = D.geocode_cached(place_key(r["location"]), None, country=None)
            cache[f"welt:{k}"] = {"name": f"welt:{k}", "lat": p[0] if p else None, "lon": p[1] if p else None}
            fresh.append(cache[f"welt:{k}"])
    if fresh:
        d.upsert("geo_places", fresh, "name")
    out = []
    for r in rows:
        k = keys[r["url"]]
        g = cache.get(k) or {}
        if g.get("lat") is None:
            g = cache.get(f"welt:{k}") or {}
        # Firmensitz nur für die Karte dieses Laufs, nicht gespeichert: Er ist nicht der Arbeitsort, und die Suche im
        # Speicher (stored_matches) nähme ihn sonst dafür
        if g.get("lat") is not None:
            pos[r["url"]] = (g["lat"], g["lon"])
            out.append({"url": r["url"], "company": r["company"], "title": r["title"], "lat": g["lat"], "lon": g["lon"]})
        elif near(r):
            pos[r["url"]] = near(r)
    if out:
        d.upsert("postings", out, "url")
    print(f"  Karte: {len(out)} von {len(rows)} Stellen verortet ({len(fresh)} Orte neu umgerechnet)")
    return pos


FAR_SLACK_KM = 10  # Ortsmitte statt Adresse: etwas Spielraum über den Umkreis hinaus


def profile_center(profile: dict):
    """Mittelpunkt der Suche: der im Suchprofil ausgewählte Ort (mit Koordinaten), sonst der eingetippte Ort."""
    if profile.get("lat") and profile.get("lon"):
        return float(profile["lat"]), float(profile["lon"])
    return D.geocode_cached(profile.get("location") or "") if profile.get("location") else None


def profile_sites(profile: dict) -> list[dict]:
    """Suchorte: der Hauptort und bis zu 2 weitere aus dem Suchprofil, alle mit demselben Umkreis.
    Je Ort {"name", "center"}; Orte ohne Koordinaten werden gesucht, nicht gefundene fallen weg."""
    out = []
    if profile.get("location"):
        out.append({"name": profile["location"], "center": profile_center(profile)})
    for x in (profile.get("extra_locations") or [])[:2]:
        name = str((x or {}).get("name") or "").strip()
        if not name or any(name.lower() == o["name"].lower() for o in out):
            continue
        try:
            c = (float(x["lat"]), float(x["lon"]))
        except (TypeError, ValueError, KeyError):
            c = D.geocode_cached(name)
        if c:
            out.append({"name": name, "center": c})
    return out


def site_profile(profile: dict, site: dict) -> dict:
    """Das Suchprofil, als wäre der weitere Ort der Hauptort (für Jobbörse und Recherche je Ort)."""
    c = site.get("center") or (None, None)
    return profile | {"location": site["name"], "lat": c[0], "lon": c[1],
                      "places": profile.get("places") if site["name"] == profile.get("location") else []}


def near_union(*parts: dict) -> dict:
    """Firmenlisten mehrerer Orte vereinen; bei doppelten gilt die kleinere Entfernung."""
    out: dict = {}
    for part in parts:
        for k, f in (part or {}).items():
            old = out.get(k)
            if old is None or (f.get("km") is not None and (old.get("km") is None or f["km"] < old["km"])):
                out[k] = f
    return dict(sorted(out.items(), key=lambda kv: kv[1].get("km") if kv[1].get("km") is not None else 999))


AD_PLACE_SECONDS = 90  # je Lauf höchstens so lange Orte aus Anzeigen der Treffer nachlesen


def drop_far(d: DB, uid: str, profile: dict, hits: list, pos: dict) -> list:
    """Letzte Ortsprüfung vor dem Eintragen und Melden. Maßgeblich ist der gespeicherte Ort der Stelle: Er kann aus der
    Anzeige stammen (read_details), wenn die Liste der Karriereseite keinen nannte. Kennt die Ortsliste den Ort,
    entscheidet sie (keiner der gleichnamigen Orte nahe: raus), sonst die Koordinaten aus locate. Stellen mit unklarem
    Ort (ohne Ort aus einer deutschlandweiten Liste, siehe classify) bleiben nur, wenn die Anzeige einen nahen Ort nennt.
    Ferne Stellen werden je Person vermerkt, damit sie nicht wiederkommen; unklare nicht, ihr Ort kann noch kommen."""
    centers = search_centers(profile)
    if not centers or not hits:
        return hits
    limit = (profile.get("radius_km") or 25) * 1.15 + FAR_SLACK_KM
    rows = [] if DRY else get_in(d, "postings", "url", {h[0].url for h in hits},
                                 "url,company,title,location,lat,lon,detail_checked_at")
    # Ort noch nicht aus der Anzeige gelesen, und die Liste nennt keinen bestimmten: jetzt lesen (je Anzeige einmal)
    todo = [r for r in rows if not r.get("detail_checked_at") and needs_place(r.get("location"))]
    from_ad = set()
    if todo:
        stamp = now().isoformat()
        got = [ad_place_row(r, f, stamp) for r, f in read_ad_places(todo, AD_PLACE_SECONDS, per_host=60, workers=12)]
        got = [g for g in got if "detail_checked_at" in g]
        if got:
            upsert_mixed(d, "postings", got, "url")
            new = {g["url"]: g["location"] for g in got if g.get("location")}
            from_ad = set(new)
            for r in rows:
                r["location"] = new.get(r["url"], r.get("location"))
        print(f"  Orte aus {len(got)} von {len(todo)} Anzeigen nachgelesen")
    stored = {r["url"]: r.get("location") or "" for r in rows}
    # Mail und Dashboard zeigen den genaueren Ort aus der Anzeige statt "Germany"/"Standort" aus der Liste
    for h in hits:
        better = (stored.get(h[0].url) or "").strip()
        if better and not needs_place(better) and needs_place(job_location(h[0])):
            h[0].location = better

    def near(p):
        return any(D.km_between(c, p) <= limit for c in centers)

    far, unclear = [], []
    for h in hits:
        j = h[0]
        if j.extra.get("entfernung") is not None:  # Jobbörse: Entfernung gemessen, das zählt (classify)
            continue
        loc = (stored.get(j.url) or "").strip() or job_location(j)
        keys = place_keys(loc)
        known = [v for k in keys[:6] for v in [_near_verdict(orte.candidates(k) or [], profile)] if v]
        if known:
            if all(v == "fern" for v in known):
                far.append(h)
            continue
        if needs_place(loc):  # auch die Anzeige nennt keinen bestimmten Ort
            if profile.get("user_id") in (j.extra.get("ort_unklar") or ()):
                unclear.append(h)  # deutschlandweite Liste: der Firmensitz sagt nichts
            continue                # sonst gilt der Firmensitz (classify)
        if j.url in from_ad:  # die Anzeige nennt einen Ort, den die Ortsliste nicht kennt: Ausland ("New Delhi, IN")
            far.append(h)
            continue
        p = pos.get(j.url)
        if not p or near(p):
            continue
        # Mehrere Orte genannt ("Karlsruhe, München"): liegt einer im Umkreis, bleibt die Stelle
        others = [D.geocode_cached(k, centers[0]) for k in keys[1:4]]
        if any(o and near(o) for o in others):
            continue
        far.append(h)
    if not far and not unclear:
        return hits
    if far and not DRY:
        t = now().isoformat()
        d.upsert("posting_verdicts", [{"user_id": uid, "posting_url": h[0].url, "fits": False,
                                       "reason": "Ort laut Anzeige außerhalb", "checked_at": t} for h in far],
                 "user_id,posting_url")
    if far:
        print(f"  {len(far)} Treffer liegen laut Anzeige außerhalb des Umkreises")
    if unclear:
        print(f"  {len(unclear)} Treffer ohne Ort aus deutschlandweiten Listen weggelassen")
    ids = {id(h) for h in far + unclear}
    return [h for h in hits if id(h) not in ids]


def judge(d: DB, uid: str, profile: dict, cands: list, limit: int = JUDGE_MAX, stats: dict | None = None,
          fetch: bool = True) -> list:
    """cands: (Job, score, Hinweis) nach den harten Filtern (Ort, Erfahrungsstufe, Ausschlusswörter, Vermittler).
    Die KI entscheidet je Stelle, ob sich die Person darauf bewerben würde: nach der Art der Arbeit, nicht nach
    Wörtern im Titel ("UAV Systems Engineer - Propulsion" passt zu "Entwicklungsingenieur"). Urteile werden je
    Person gespeichert, damit regelmäßige Läufe nur neue Stellen prüfen. Gibt die passenden zurück."""
    if not cands:
        return []
    if not ai.enabled():
        return [h for h in cands if h[1] > 0]
    stored = {}
    if not DRY:
        for r in get_in(d, "posting_verdicts", "posting_url", {h[0].url for h in cands}, "posting_url,fits",
                        f"&user_id=eq.{uid}"):
            stored[r["posting_url"]] = r["fits"]
    keep = [h for h in cands if stored.get(h[0].url) is True]
    todo = [h for h in cands if h[0].url not in stored]
    rows, t = [], now().isoformat()

    # Klar fremde Titel (Vertrieb, Buchhaltung, Pflege … für einen Konstrukteur) fallen ohne KI weg.
    ranked = sorted(zip(closeness(profile, todo), todo), key=lambda x: (x[1][1] <= 0, -x[0]))
    near, far = [], 0
    for sim, h in ranked:
        if h[1] > 0 or sim >= JUDGE_FLOOR:
            near.append(h)
        else:
            far += 1
            rows.append({"user_id": uid, "posting_url": h[0].url, "fits": False, "reason": "Titel fern vom Profil",
                         "checked_at": t})
    if len(near) > limit:
        print(f"  {len(near)} Stellen offen, die KI prüft die {limit} nächsten")
        near = near[:limit]

    # Berufsfelder: jede Stelle ist einmal für alle eingeordnet. Liegt sie in keinem Feld des Profils (und hat kein
    # Suchwort im Titel), fällt sie ohne Prüfung je Person weg. Ohne Einordnung entscheidet die Prüfung je Person.
    wanted = set(profile.get("fields") or [])
    other = direct = 0
    sure = []  # Suchwort im Titel und passendes Feld
    if wanted:
        field_of = classify_postings(d, [h[0] for h in near])
        keep_near = []
        for h in near:
            f = field_of.get(h[0].url)
            if h[1] >= 3 and f in wanted:
                sure.append(h)
            elif h[1] > 0 or f is None or f in wanted:
                keep_near.append(h)
            else:
                other += 1
                rows.append({"user_id": uid, "posting_url": h[0].url, "fits": False, "reason": f"Feld: {f}"[:200],
                             "checked_at": t})
        near = keep_near

    # Anzeigentext, einmal je Stelle für alle gelesen: Verlangt sie mehr Jahre, als die Person gewählt hat, fällt sie
    # ohne KI weg. Mit einem Satz aus der Anzeige prüft die KI auch Treffer über Titel und Feld, denn der Titel kann
    # täuschen ("Systems Engineer" in der Funktechnik). Ohne lesbaren Text bleiben die ohne KI drin: über den Titel
    # allein urteilt die KI hier nur zufällig anders.
    info = read_details(d, [h[0] for h in near + sure], fetch)
    levels = profile.get("experience_levels")
    too_senior, ask, sure_ids = 0, [], {id(h) for h in sure}
    for h in near + sure:
        x = info.get(h[0].url) or {}
        if not years_ok(x.get("years"), levels):
            too_senior += 1
            rows.append({"user_id": uid, "posting_url": h[0].url, "fits": False,
                         "reason": f"verlangt {x['years']} Jahre", "checked_at": t})
        elif id(h) in sure_ids and not x.get("summary"):
            keep.append(h)
            direct += 1
            rows.append({"user_id": uid, "posting_url": h[0].url, "fits": True, "reason": "Titel und Feld",
                         "checked_at": t})
        else:
            ask.append(h)
    near = ask

    if stats is not None:
        stats["checked"] = len(near)
    chunks = [near[i:i + AI_CHUNK] for i in range(0, len(near), AI_CHUNK)]

    def check(chunk):
        items = [{"i": i, "title": j.title, "company": j.company, "summary": (info.get(j.url) or {}).get("summary")}
                 for i, (j, _s, _n) in enumerate(chunk)]
        for _ in range(2):
            try:
                return ai.check_postings(matching_profile(profile), items, same_field=bool(wanted))
            except Exception as e:  # noqa: BLE001
                err = e
        print(f"  KI-Prüfung übersprungen: {type(err).__name__}")
        return None

    with ThreadPoolExecutor(max_workers=10) as ex:
        results = list(ex.map(check, chunks))
    failed = 0
    for chunk, fits in zip(chunks, results):
        if fits is None:  # KI nicht erreichbar: nur Treffer über den Titel, nichts speichern
            failed += len(chunk)
            keep += [h for h in chunk if h[1] > 0]
            continue
        for i, h in enumerate(chunk):
            ok = i in fits
            rows.append({"user_id": uid, "posting_url": h[0].url, "fits": ok, "reason": None, "checked_at": t})
            if ok:
                keep.append(h)
    if rows and not DRY:
        d.upsert("posting_verdicts", rows, "user_id,posting_url")
    print(f"  KI-Prüfung: {len(keep)} von {len(cands)} passen ({len(stored)} schon beurteilt, "
          f"{far} fern, {other} anderes Feld, {too_senior} verlangen zu viel Erfahrung, "
          f"{direct} Titel und Feld ohne Anzeigentext, {len(near)} geprüft"
          f"{f', {failed} ohne KI' if failed else ''})")
    return keep


# ---------------------------------------------------------------- Datenbank-Helfer

def db() -> DB:
    return DB(os.environ["SAAS_SUPABASE_URL"], os.environ["SAAS_SUPABASE_SERVICE_KEY"])


def in_list(values) -> str:
    return "(" + ",".join('"' + str(v).replace('"', '\\"') + '"' for v in values) + ")"


MAX_IN_CHARS = 6000  # Länge der kodierten Liste je Anfrage; zu lange Adressen beantwortet die Datenbank mit 500


def in_chunks(values, max_items=150, max_chars=MAX_IN_CHARS):
    """Werte für `in.(...)`-Filter in Gruppen teilen: höchstens max_items je Gruppe und höchstens max_chars
    kodierte Zeichen. Lange Stellen-Adressen (Capgemini, SuccessFactors) sprengen sonst die URL."""
    part, size = [], 0
    for v in values:
        n = len(quote('"' + str(v) + '",'))
        if part and (len(part) >= max_items or size + n > max_chars):
            yield part
            part, size = [], 0
        part.append(v)
        size += n
    if part:
        yield part


def get_in(d: DB, table: str, column: str, values, select="*", extra=""):
    out = []
    for part in in_chunks(values):
        out += d.get(table, f"select={select}&{column}=in.{quote(in_list(part))}{extra}")
    return out


def update_scan(d: DB, scan_id: str, **values):
    if DRY or not scan_id:
        return
    d.patch("scans", f"id=eq.{scan_id}", values)


def claim_scan(d: DB, scan_id: str) -> bool:
    """Scan atomar von 'queued' auf 'running' setzen; False, wenn ein anderer Worker schneller war."""
    r = requests.patch(f"{d.base}/scans?id=eq.{scan_id}&status=eq.queued",
                       headers=d.h | {"Prefer": "return=representation"},
                       data=json.dumps({"status": "running", "started_at": now().isoformat()}), timeout=30)
    return r.ok and bool(r.json())


EMP_COLS = ("id,name,name_norm,careers_url,website,logo_url,city,baseline_at,industries,lat,lon,size,"
            "crawler_status,crawler_checked_at")


def ensure_employers(d: DB, found: dict) -> dict:
    """found: name_norm -> {name, city, plz, website?, source?}. Legt fehlende Firmen an, gibt name_norm -> Zeile zurück."""
    if not found:
        return {}
    existing = {r["name_norm"]: r for r in get_in(d, "employers", "name_norm", found.keys(), EMP_COLS)}
    new = [{"name": f["name"][:200], "name_norm": key, "city": f.get("city"), "plz": f.get("plz"),
            "website": f.get("website"), "source": f.get("source") or "arbeitsagentur",
            # Karriereseite aus der Recherche gleich mitnehmen; falsche fallen beim Lesen auf und werden repariert
            "careers_url": f["careers_url"] if is_real_careers(f.get("careers_url"))
            and str(f["careers_url"]).startswith(("https://", "http://")) else None,
            "lat": f.get("lat"), "lon": f.get("lon"), "industries": f.get("industries") or [],
            "size": f.get("size") or None}
           for key, f in found.items() if key not in existing]
    if new and not DRY:
        d.insert_ignore("employers", new, "name_norm")
        existing |= {r["name_norm"]: r for r in get_in(d, "employers", "name_norm", [n["name_norm"] for n in new], EMP_COLS)}
    elif new:
        for n in new:
            existing[n["name_norm"]] = {**n, "id": "dry-" + n["name_norm"], "careers_url": None, "logo_url": None,
                                        "baseline_at": None}
    return existing


def store_postings(d: DB, rows: list[dict]):
    """Neue Stellen anlegen (first_seen bleibt bei bekannten erhalten), bei allen last_seen setzen."""
    if DRY or not rows:
        return
    by_url = {r["url"]: r for r in rows}
    old = {r["url"]: r for r in get_in(d, "postings", "url", by_url.keys(), "url,lat")}
    known = set(old)
    fresh = [r for u, r in by_url.items() if u not in known]
    if fresh:
        d.insert_ignore("postings", fresh, "url")
    t = now().isoformat()
    # bekannte Stellen ohne Ort bekommen den Ort, wenn der Leser ihn inzwischen findet; ein vorhandener Ort bleibt
    # (er kann aus der Anzeige nachgelesen sein, siehe detail_places)
    placed = [u for u in known if old[u].get("lat") is None and by_url[u].get("lat") is not None]
    if placed:
        d.upsert("postings", [{"url": u, "company": by_url[u]["company"], "title": by_url[u]["title"], "last_seen": t,
                               "location": by_url[u]["location"], "lat": by_url[u]["lat"], "lon": by_url[u]["lon"],
                               "gone_at": None}
                              for u in placed], "url")
    rest = known - set(placed)
    if rest:
        d.upsert("postings", [{"url": u, "company": by_url[u]["company"], "title": by_url[u]["title"],
                               "last_seen": t, "gone_at": None} for u in rest], "url")  # wieder in der Liste: wieder da


def posting_row(j: Job, employer_id: str | None, employer: dict | None = None) -> dict:
    t = now().isoformat()
    link = j.extra["link"] = job_link(j, employer)  # auch für die Mail
    return {"url": j.url, "employer_id": employer_id if employer_id and not str(employer_id).startswith("dry-") else None,
            "company": j.company, "title": j.title, "title_norm": norm_title(j.title),
            "location": (j.location or "")[:300], "posted_date": j.posted, "source": j.source,
            "distance_km": _float(j.extra.get("entfernung")), "first_seen": t, "last_seen": t,
            "link_url": link, "lat": _float(j.extra.get("lat")), "lon": _float(j.extra.get("lon"))}


def _site(url: str | None) -> str:
    """Domain ohne Subdomain: "jobs.hensoldt.net" -> "hensoldt.net"."""
    host = urlparse(url or "").netloc.lower().split(":")[0]
    return ".".join(host.split(".")[-2:])


LIST_PAGE = re.compile(r"search|suche|viewalljobs|blog|news|presse|arbeiten-bei|so-koennen|unsere-stellen|benefits", re.I)
AD_ID_PARAM = re.compile(r"(^|&)(id|jobid|job_id|jobId|req|reqid|requisition\w*|posting\w*|pid|stellenid|vacancy\w*)=[\w-]*\d", re.I)


def _ascii_words(text: str) -> set[str]:
    t = (text or "").lower().replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode()
    return {w for w in re.findall(r"[a-z]{5,}", t)}


def generic_link(url: str | None, careers: str | None = None, title: str | None = None) -> bool:
    """Führt der Link nicht erkennbar auf eine bestimmte Anzeige? (Startseite, allgemeine Stellenliste, Blog,
    Produktseite, "Arbeiten bei uns") Eine Anzeige erkennt man an einer Stellennummer (im Pfad oder als Parameter)
    oder an Wörtern des Stellentitels im Pfad ("/jobangebot/teamleiter-immobilienfinanzierung")."""
    if not url:
        return True
    u = urlparse(url)
    if careers and url.rstrip("/").split("?")[0] == careers.rstrip("/").split("?")[0]:
        return True
    segs = [s for s in u.path.split("/") if s]
    last = segs[-1] if segs else ""
    if LIST_PAGE.search(last):
        return True
    if AD_ID_PARAM.search(u.query) or any(re.search(r"\d{4,}|[0-9a-f]{12,}", s, re.I) for s in segs[-2:]):
        return False
    path_words = _ascii_words(" ".join(re.split(r"[-_.]", " ".join(segs))))
    return not (title and path_words & (_ascii_words(title) - {"m-w-d", "mwd", "gesucht", "mitarbeiter"}))


def job_link(j: Job, employer: dict | None) -> str | None:
    """Wohin ein Klick auf eine Stelle aus der Jobbörse führt: die Anzeige bei der Firma (eigene Seite oder ihr
    Bewerberportal). None: die Anzeige der Jobbörse bleibt der Link. Das gilt auch, wenn die Firma nur ihre
    allgemeine Karriereseite angibt: Dort müsste man die Stelle erst suchen, die Jobbörse zeigt die Anzeige selbst.
    Externe Links auf Jobportale (jobvector, get-in-engineering …) zählen nicht."""
    if j.source != "Arbeitsagentur":
        return None
    e = employer or {}
    ext = j.extra.get("externe_url")
    if ext and not generic_link(ext, e.get("careers_url"), j.title):
        site, key = _site(ext), company_key(j.company)
        own = {_site(u) for u in (e.get("website"), e.get("careers_url")) if is_real_careers(u)}
        if site in own or D.ATS_HOSTS.search(urlparse(ext).netloc) or                 (len(key) >= 4 and key[:12] in re.sub(r"[^a-z0-9]", "", site.split(".")[0])) or                 (len(site.split(".")[0]) >= 4 and re.sub(r"[^a-z0-9]", "", site.split(".")[0]) in key):
            return ext[:1000]
    return None


def _float(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def portal_of(errors) -> str | None:
    """Hat der Leser die eigentliche Stellenliste woanders gefunden (z. B. Workday hinter der Karriereseite)?"""
    for x in errors or []:
        if x.startswith("INFO: Stellenportal "):
            return x.split(" ", 2)[2].strip()
    return None


def move_careers_url(d: DB, old: str, new: str):
    """Karriereseite überall durch die gefundene Stellenliste ersetzen (Firma und Firmenlisten der Nutzer)."""
    if DRY or not new or new == old:
        return
    d.patch("employers", f"careers_url=eq.{quote(old, safe='')}", {"careers_url": new})
    d.patch("user_employers", f"careers_url=eq.{quote(old, safe='')}", {"careers_url": new, "updated_at": now().isoformat()})


def aa_search_url(name: str, city: str | None) -> str:
    return (f"https://www.arbeitsagentur.de/jobsuche/suche?was={quote(name)}"
            f"&wo={quote(city or '')}&umkreis=25")


THIN_KONZERN = 30   # liefert die Seite eines Konzerns weniger Stellen, fragen wir zusätzlich die Jobbörse


def aa_fill(pages: dict, firms: list[tuple]) -> dict:
    """firms: (url, Name, Ort, Größe). Für Firmen, deren Karriereseite nichts oder (Konzern) auffällig wenig geliefert
    hat, die Stellen aus der Jobbörse nach dem Firmennamen holen: url -> zusätzliche Jobs. Siemens, Infineon oder
    IABG zeigen ihre Stellen nur per JavaScript oder blocken Abrufe, inserieren aber bei der Arbeitsagentur."""
    thin = {}
    for url, name, city, size in firms:
        if url and name and len(pages.get(url, ([],))[0]) < (THIN_KONZERN if size == "konzern" else 1):
            thin.setdefault(url, (name, city))

    legal = re.compile(r"\b(gmbh|mbh|ag|se|kg|kgaa|co\.?|e\.\s?v\.|ug|ohg|inc\.?|ltd\.?|technologies)\b|&|,|\(.*?\)", re.I)

    def one(item):
        url, (name, city) = item
        short = re.sub(r"\s+", " ", legal.sub(" ", name)).strip() or name  # "IABG mbH" findet nichts, "IABG" schon
        try:
            return url, arbeitsagentur_company(name, aa_search_url(short, city))
        except Exception:  # noqa: BLE001
            return url, []

    out = {}
    with ThreadPoolExecutor(max_workers=6) as ex:
        for url, jobs in ex.map(one, thin.items()):
            if jobs:
                out[url] = jobs
    if thin:
        print(f"  Jobbörse nach Firmenname: {len(thin)} Firmen gefragt, {sum(map(len, out.values()))} Stellen")
    return out


def is_real_careers(url: str | None) -> bool:
    return bool(url) and "arbeitsagentur.de" not in url


# ---------------------------------------------------------------- Arbeitsagentur je Profil

def aa_for_profile(profile: dict, days=None, pages=1):
    """Stellen, Firmen und Orte im Umkreis aus der Jobbörse."""
    jobs, errors = [], []
    # kurze Fachbegriffe vor den Jobtiteln: die Jobbörse sucht wörtlich, "Arbeitsmedizin" findet ein Vielfaches
    # von "Arzt in Weiterbildung (Assistenzarzt) für Arbeitsmedizin"
    requested = role_context(profile.get("roles") or [])
    roles = requested[:4] + role_variants(profile, "search_terms") + requested[4:] + role_variants(profile)
    where = [s["name"] for s in profile_sites(profile)] or [profile["location"]]
    # Option im Profil: auch Zeitarbeit und private Vermittler (ohne die Filter liefert die Jobbörse alles)
    agencies = {"zeitarbeit": None, "pav": None} if profile.get("include_agencies") else {}
    for loc, role in [(w, r) for w in where for r in list(dict.fromkeys(r.strip() for r in roles if r and r.strip()))[:MAX_ROLES]]:
        for page in range(1, pages + 1):
            try:
                res = arbeitsagentur_search(role, loc, profile.get("radius_km") or 25, days=days,
                                            extra={"page": page, **agencies})
            except Exception as e:  # noqa: BLE001
                errors.append(f"{role}: {e}")
                break
            jobs += res
            time.sleep(0.4)
            if len(res) < 100:
                break
    # Einstiegsstellen: Praktika, Trainee-Stellen und Abschlussarbeiten führt die Jobbörse als eigene Angebotsart,
    # Werkstudentenjobs als Arbeit mit "Werkstudent" im Titel
    kinds = entry_kinds(profile)
    for loc, role in [(w, r) for w in where for r in requested[:3]]:
        queries = []
        if set(kinds) & {"praktikum", "trainee", "abschlussarbeit"}:
            queries.append((role, {"angebotsart": 34, **agencies}))
        if "werkstudent" in kinds:
            queries.append((f"Werkstudent {role}", dict(agencies)))
        for q, extra in queries:
            try:
                jobs += arbeitsagentur_search(q, loc, profile.get("radius_km") or 25, days=days, extra=extra)
            except Exception as e:  # noqa: BLE001
                errors.append(f"{q}: {e}")
            time.sleep(0.4)
    places, employers, seen = {}, {}, set()
    for j in jobs:
        km = _float(j.extra.get("entfernung"))
        plz, _, city = (j.location or "").partition(" ")
        if km is not None:
            for key in (city.strip().lower(), plz.strip()):
                if key:
                    places[key] = min(places.get(key, 999), km)
        if not j.company or C.AGENCY_PATTERN.search(j.company):
            continue
        key = norm_name(j.company)
        if not key:
            continue
        e = employers.setdefault(key, {"name": j.company, "city": city.strip() or None, "plz": plz.strip() or None,
                                       "km": km, "source": "arbeitsagentur"})
        if km is not None and (e["km"] is None or km < e["km"]):
            e.update(city=city.strip() or None, plz=plz.strip() or None, km=km)
    unique = []
    for j in jobs:
        if j.url not in seen:
            seen.add(j.url)
            unique.append(j)
    return unique, employers, places, errors


# ---------------------------------------------------------------- Mail

def mask_mail(addr: str) -> str:
    """Für Protokolle (das Projekt ist öffentlich, die Protokolle der Läufe auch): a***@domain.de."""
    user, _, dom = (addr or "").partition("@")
    return f"{user[:1]}***@{dom}" if dom else "***"


def unsubscribe_url(profile: dict) -> str | None:
    """Link zum Abbestellen ohne Anmeldung (zufälliges Kennwort je Profil, Spalte unsubscribe_token)."""
    token = profile.get("unsubscribe_token")
    return f"{SITE}/abbestellen?t={token}" if token else None


def send_mail(to: str, subject: str, body: str, unsubscribe: str | None = None):
    if DRY:
        out = Path("out")
        out.mkdir(exist_ok=True)
        (out / f"mail-{re.sub(r'[^a-z0-9]+', '-', to.lower())}.html").write_text(body, encoding="utf-8")
        print("  [Testlauf] Mail vorbereitet")
        return
    key = os.environ.get("RESEND_API_KEY")
    if not key:
        print("  Kein RESEND_API_KEY, Mail nicht gesendet.")
        return
    msg = {"from": MAIL_FROM, "to": [to], "subject": subject, "html": body}
    if unsubscribe:  # Abbestellen direkt im Postfach (Gmail, Apple Mail): Ein-Klick nach RFC 8058
        msg["headers"] = {"List-Unsubscribe": f"<{unsubscribe.replace('/abbestellen?', '/api/abbestellen?')}>",
                          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"}
    r = requests.post("https://api.resend.com/emails", headers={"Authorization": f"Bearer {key}"},
                      json=msg, timeout=60)
    print(f"  Mailversand: HTTP {r.status_code}")
    if not r.ok:
        print(f"  Mail-Fehler: HTTP {r.status_code}")


def plural(n, one, many):
    return f"{n} {one if n == 1 else many}"


# ---------------------------------------------------------------- Karriereseiten lesen

def abroad_only(location: str | None) -> bool:
    """Nennt die Ortsangabe nur Orte im Ausland ("London, United Kingdom", "Riyadh, sa", "Paris; Lyon")? Eine
    Angabe mit einem deutschen Ort ("München; London") oder ohne Ort gilt nicht als Ausland."""
    import ats_catalog as A
    import orte
    loc = (location or "").strip()
    if not loc or re.search(r"(?i)deutschland|germany|,\s*(de|deu)\b|^deu\b", loc):
        return False
    # Workday weltweit: "NLD – Boxmeer", "IND - Telangana - Hyderabad" (Ländercode mit drei Buchstaben vorn)
    if re.match(r"^[A-Z]{3}\s*[–-]\s", loc) and not loc.startswith("DEU") and not re.search(r"\((DE|DEU)\)", loc):
        rest = re.sub(r"^[A-Z]{3}\s*[–-]\s*", "", loc)  # "MUC - München": Flughafenkürzel, kein Land
        if not any(orte.lookup(k, sure=False) for k in place_keys(rest)):
            return True
    if not (A.FOREIGN.search(loc) or A.foreign_code(loc)):
        return False
    keys = place_keys(A.OFFICE_WORDS.sub(" ", loc))
    if any(k in orte.REGIONS for k in keys) or re.search(r"(?i)niedersachsen|bayern|nordrhein|baden-w|hessen", loc):
        return False  # "Edewecht/Niedersachsen, Poznań, PL": auch ein deutscher Ort
    return not any(orte.lookup(k, sure=False) for k in keys)


def trim_store_jobs(company: str, res):
    """Stellen weglassen, die nicht zu unseren Nutzern passen: Stellen nur im Ausland (die Suche ist für
    Deutschland; viele internationale Firmen listen Tausende) und bei Handelsketten (config.RETAIL_CHAIN) Stellen in
    Markt, Filiale und Lager."""
    jobs, kind, errors = res
    keep = [j for j in jobs if not abroad_only(j.location)]
    if len(keep) < len(jobs):
        errors = list(errors) + [f"INFO: {len(jobs) - len(keep)} Stellen im Ausland ausgelassen"]
    if C.RETAIL_CHAIN.search(company or "") or C.RETAIL_CHAIN_EXACT.match((company or "").strip()):
        n = len(keep)
        keep = [j for j in keep if not C.STORE_JOB.search(j.title or "")]
        if len(keep) < n:
            errors = list(errors) + [f"INFO: {n - len(keep)} Filial- und Lagerstellen ausgelassen"]
    return keep, kind, errors


def read_pages(targets: list[tuple[str, str]], use_browser: bool, progress=None, on_batch=None, every: int = 15,
               depth: int = 0, http_workers: int = 8):
    """targets: (url, Firmenname). Gibt url -> (jobs, kind, errors) zurück.
    on_batch: bekommt während des Lesens je `every` fertige Seiten (url -> Ergebnis), damit der Startscan die Stellen
    schon auswählen und zeigen kann, während der Rest noch gelesen wird. Läuft im aufrufenden Thread."""
    def needs_browser(u):
        return any(detect(p.strip()) in ("workday", "browser") for p in u.split("|") if p.strip())

    targets = list(dict(targets).items())
    http = [t for t in targets if not needs_browser(t[0])]
    browser = [t for t in targets if needs_browser(t[0])]
    results, done = {}, 0
    lock = threading.Lock()

    def tick():
        nonlocal done
        with lock:
            done += 1
            if progress and (done % 3 == 0 or done == len(targets)):
                progress(done)

    def http_one(t):
        res = trim_store_jobs(t[1], fetch_company(t[1], t[0], None))
        tick()
        return res

    def browser_one(t):
        res = trim_store_jobs(t[1], fetch_company_isolated(t[1], t[0], timeout=300))  # Portale blättern bis 170 s
        tick()
        return res

    buf: dict = {}

    def collect(futures: dict):
        for f in as_completed(futures):
            url = futures[f][0]
            results[url] = buf[url] = f.result()
            if on_batch and len(buf) >= every:
                on_batch(dict(buf))
                buf.clear()
        if on_batch and buf:
            on_batch(dict(buf))
        buf.clear()

    with ThreadPoolExecutor(max_workers=http_workers) as ex:
        collect({ex.submit(http_one, t): t for t in http})
    if use_browser and browser:
        with ThreadPoolExecutor(max_workers=BROWSER_WORKERS) as ex:
            collect({ex.submit(browser_one, t): t for t in browser})
    else:
        for t in browser:
            results[t[0]] = ([], "browser", ["Browser nicht installiert"])
    rescued = rescue_empty(results, dict(targets), use_browser, depth) if depth <= 1 else {}
    results.update(rescued)
    if on_batch and rescued:
        on_batch(rescued)
    return results


# ---------------------------------------------------------------- KI liest Seiten, an denen die Regeln scheitern

AI_RESCUE_MAX = int(os.environ.get("SCAN_AI_RESCUE_MAX", 80))  # neue KI-Prüfungen je Lauf (gespeicherte zählen nicht)


def _page_hash(snap: dict) -> str:
    import hashlib
    body = re.sub(r"\d{1,2}\.\d{1,2}\.\d{2,4}|\s+", " ", snap.get("text") or "")  # Datum und Leerraum ändern nichts
    links = "|".join(sorted(h for _t, h in snap.get("links") or []))
    return hashlib.sha1((body + "#" + links).encode("utf-8", "ignore")).hexdigest()


def rescue_empty(results: dict, names: dict, use_browser: bool, depth: int = 0) -> dict:
    """Karriereseiten, auf denen die Regeln keine einzige Stelle erkannt haben, liest die KI: Sie findet Stellen ohne
    '(m/w/d)' und ohne eigenen Link (z. B. 'COMPOSITE DESIGN ENGINEER'), den Link zur eigentlichen Stellenliste
    ('Zu den Stellenanzeigen') oder erkennt, dass es gerade keine Stellen gibt. Das Ergebnis wird je Adresse
    gespeichert und wiederverwendet, solange sich die Seite nicht ändert. Gibt url -> neues Ergebnis zurück."""
    from sources import SNAPSHOTS
    if not ai.enabled():
        return {}
    todo = []
    for url, (jobs, _kind, errs) in results.items():
        if jobs or any("keine offenen Stellen" in e for e in errs):
            continue
        part = re.sub(r"\s*#browser$", "", url.split("|")[0].strip())
        snap = SNAPSHOTS.get(part)
        if snap and len((snap.get("text") or "").strip()) >= 80:
            todo.append((url, part, snap))
    if not todo:
        return {}
    d = db()
    cache = {r["url"]: r for r in get_in(d, "page_checks", "url", [p for _u, p, _s in todo])}
    asked, out, follow = 0, {}, {}
    for url, part, snap in todo:
        h = _page_hash(snap)
        hit = cache.get(part)
        if hit and hit["text_hash"] == h:
            res = {"verdict": hit["verdict"], "jobs": hit.get("jobs") or [], "listing_url": hit.get("listing_url") or ""}
        elif asked < AI_RESCUE_MAX:
            asked += 1
            try:
                res = ai.read_job_page(names.get(url, ""), snap["url"], snap["text"], snap["links"])
            except Exception as ex:  # noqa: BLE001
                print(f"  KI-Lesen fehlgeschlagen: {type(ex).__name__}")
                continue
            if not DRY:
                d.upsert("page_checks", [{"url": part, "text_hash": h, "verdict": res["verdict"], "jobs": res["jobs"],
                                          "listing_url": res["listing_url"] or None, "checked_at": now().isoformat()}],
                         "url")
        else:
            continue
        jobs, kind, errs = results[url]
        links = {href for _t, href in snap["links"]}
        if res["verdict"] == "jobs" and res["jobs"]:
            found, seen = [], set()
            for j in res["jobs"]:
                link = j["url"] if j["url"] in links else ""
                key = link or f"{snap['url'].split('#')[0]}#stelle-{re.sub(r'[^a-z0-9]+', '-', j['title'].lower()).strip('-')[:80]}"
                if key in seen:
                    continue
                seen.add(key)
                found.append(Job(names.get(url, ""), j["title"], key, j["place"], None, "KI (Karriereseite)"))
            out[url] = (found, f"{kind}>ki", [e for e in errs if e.startswith("INFO")] + ["INFO: Stellen per KI erkannt"])
        elif res["verdict"] == "listing" and res["listing_url"] in links and depth == 0:
            target = res["listing_url"]
            if D.public_url(target) and target.split("#")[0].rstrip("/") != part.split("#")[0].rstrip("/"):
                follow[url] = target
        elif res["verdict"] == "none":
            out[url] = ([], kind, [e for e in errs if e.startswith("INFO")] + ["INFO: Seite meldet keine offenen Stellen (KI)"])
    if follow:
        # Die eigentliche Stellenliste lesen; liefert sie Stellen, wird sie als neue Karriereseite übernommen
        sub = read_pages([(t, names.get(u, "")) for u, t in follow.items()], use_browser, depth=depth + 1)
        for url, target in follow.items():
            jobs2, kind2, errs2 = sub.get(target, ([], "", []))
            if jobs2:
                out[url] = (jobs2, kind2, errs2 + [f"INFO: Stellenportal {target}"])
    if asked or out:
        print(f"  KI hat {len(todo)} Seiten ohne erkannte Stellen geprüft ({asked} neu): "
              f"{sum(1 for v in out.values() if v[0])} mit Stellen")
    return out


# ---------------------------------------------------------------- Startscan

# Texte für den Ladebildschirm (scans.phase): was gerade passiert, in Worten der Nutzer
PHASES = ["Dein Suchprofil wird ausgewertet", "Firmen in deiner Nähe werden gesucht",
          "Karriereseiten der Firmen werden zugeordnet", "Karriereseiten werden gelesen",
          "KI prüft, welche Stellen zu dir passen", "Dein Ergebnis wird per Mail verschickt"]


def _ts(v) -> datetime | None:
    try:
        return datetime.fromisoformat(str(v).replace("Z", "+00:00")) if v else None
    except ValueError:
        return None


def read_recently(e: dict | None, url: str | None = None, hours: float = FRESH_HOURS) -> bool:
    """Wurde die Karriereseite der Firma in den letzten FRESH_HOURS Stunden ganz und fehlerfrei gelesen (zentraler
    Abruf oder Startscan eines anderen Nutzers)? Dann nimmt der Startscan ihre Stellen aus der Datenbank."""
    e = e or {}
    t = _ts(e.get("crawler_checked_at"))
    if e.get("crawler_status") != "ok" or not t or not is_real_careers(e.get("careers_url")):
        return False
    if url and url != e["careers_url"]:
        return False
    return now() - t < timedelta(hours=hours)


def cached_jobs(d: DB, employers: list[dict]) -> dict[str, list]:
    """Stellen der letzten Lesung je Karriereseite aus der Datenbank: careers_url -> [Job]. Zur letzten Lesung gehört,
    was dabei gesehen wurde (last_seen kurz vor oder nach crawler_checked_at); was älter ist, stand nicht mehr auf der
    Seite. Gesucht wird über alle Firmeneinträge mit derselben Karriereseite: eine Stelle hängt an dem Eintrag, der
    sie zuerst gelesen hat. Stellen aus der Jobbörse zählen nicht, hier geht es nur um die Karriereseite."""
    since = {e["careers_url"]: _ts(e.get("crawler_checked_at")) - timedelta(minutes=45) for e in employers}
    out: dict[str, list] = {url: [] for url in since}
    if not since:
        return out
    url_of = {e["id"]: e["careers_url"] for e in get_in(d, "employers", "careers_url", since.keys(), "id,careers_url")}
    seen_urls = set()
    for r in get_in(d, "postings", "employer_id", url_of.keys(),
                    "url,company,title,location,posted_date,source,link_url,employer_id,last_seen"):
        page = url_of.get(r["employer_id"])
        seen = _ts(r.get("last_seen"))
        if (r.get("source") == "Arbeitsagentur" or not seen or page not in since or seen < since[page]
                or not r.get("title") or r["url"] in seen_urls):
            continue
        seen_urls.add(r["url"])
        try:
            posted = date.fromisoformat(r["posted_date"]) if r.get("posted_date") else None
        except ValueError:
            posted = None
        j = Job(company=r.get("company") or "", title=r["title"], url=r["url"], location=r.get("location") or "",
                posted=posted, source=r.get("source") or "")
        j.extra["link"] = r.get("link_url")
        out[page].append(j)
    return out


def resolve_careers(item: dict) -> dict:
    """Karriereseite einer Firma ohne KI finden und prüfen.
    item: {name, website?, careers_url?, logo_url?}. Ergebnis: {website, logo_url, careers_url, ok, note, need_ai}."""
    website, logo, url = item.get("website"), item.get("logo_url"), D.board_root(item.get("careers_url"))
    if not is_real_careers(url) or D.not_careers(url):
        url = None
    if not url:
        site = website or D.guess_website(item["name"])
        if site:
            careers, logo2, final = D.find_careers(site)
            website, logo, url = final, logo or logo2, careers
    elif not logo and website:
        logo = D.inspect_site(website).get("logo")
    if not url:
        return {"website": website, "logo_url": logo, "careers_url": None, "ok": False, "note": "", "need_ai": True}
    try:  # Karriereseite verlinkt auf die eigentliche Stellenliste (z. B. Workday): die nehmen
        url = D.portal_link(url) or url
    except Exception:  # noqa: BLE001
        pass
    ok, note = D.check_careers(url)
    return {"website": website, "logo_url": logo, "careers_url": url, "ok": ok, "note": note, "need_ai": False}


GENERIC_WORDS = {"technologies", "technology", "deutschland", "germany", "group", "gruppe", "international",
                 "holding", "europe", "global", "services", "gesellschaft", "unternehmensgruppe", "konzern"}


def canon(key: str) -> str:
    """Name ohne allgemeine Zusätze, um Dubletten wie "Infineon" und "Infineon Technologies" zu erkennen."""
    words = [w for w in key.split() if w not in GENERIC_WORDS]
    return " ".join(words) or key


def screen(profile: dict, found: dict) -> dict:
    """Firmen mit der KI gegen Rollen und Branchen prüfen; gibt nur die passenden zurück (Reihenfolge bleibt).
    Nach Größe filtern wir nicht mehr (2026-12-06): die Größe ist geschätzt und bei Scale-ups und Töchtern oft daneben."""
    if not found or not ai.enabled():
        return found
    items = [{"key": str(i), "name": f["name"], "city": f.get("city"), "info": f.get("info")}
             for i, f in enumerate(found.values())]
    batches = [items[i:i + 120] for i in range(0, len(items), 120)]

    def rate(batch):
        try:
            return ai.rate_employers(matching_profile(profile), batch)
        except Exception as e:  # noqa: BLE001
            print(f"  KI-Auswahl übersprungen: {type(e).__name__}")
            return {b["key"] for b in batch}

    with ThreadPoolExecutor(max_workers=4) as ex:
        keep = set().union(*ex.map(rate, batches))
    return {k: f for i, (k, f) in enumerate(found.items()) if str(i) in keep}


def catalog_covered(d: DB, industry: str, center: tuple, radius: int) -> bool:
    since = (now() - timedelta(days=CATALOG_DAYS)).isoformat()
    runs = d.get("catalog_runs", f"select=lat,lon,radius_km&industry=eq.{quote(industry)}&created_at=gte.{quote(since)}")
    return any(r["radius_km"] >= radius and D.km_between(center, (r["lat"], r["lon"])) <= 15 for r in runs)


def catalog_employers(d: DB, industries: list[str], center: tuple, radius: int) -> dict:
    """Firmen aus dem gemeinsamen Katalog, die zu einer der Branchen gehören und im Umkreis liegen."""
    if not industries or DRY:
        return {}
    lat, lon = center
    dlat, dlon = radius / 111, radius / (111 * max(0.2, math.cos(math.radians(lat))))
    arr = "{" + ",".join('"' + i.replace('"', "") + '"' for i in industries) + "}"
    rows = d.get("employers", f"select={EMP_COLS}&industries=ov.{quote(arr)}&lat=gte.{lat - dlat}&lat=lte.{lat + dlat}"
                              f"&lon=gte.{lon - dlon}&lon=lte.{lon + dlon}")
    out = {}
    for r in rows:
        km = D.km_between(center, (r["lat"], r["lon"]))
        if km <= radius:
            out[r["name_norm"]] = {"name": r["name"], "city": r.get("city"), "km": round(km, 1), "size": r.get("size"),
                                   "website": r.get("website"), "careers_url": r.get("careers_url"),
                                   "info": ", ".join(r.get("industries") or [])}
    return dict(sorted(out.items(), key=lambda kv: kv[1]["km"]))


def top_employers(center: tuple, radius: int) -> dict:
    """Feste Liste großer Arbeitgeber (top_arbeitgeber.csv, von Hand gepflegt): die mit einem Standort im Umkreis,
    mit dem nächsten Standort und der eingetragenen Karriereseite."""
    if not center or not TOP_FILE.exists():
        return {}
    import csv
    out = {}
    with TOP_FILE.open(encoding="utf-8") as fh:
        for r in csv.DictReader(fh, delimiter=";"):
            name = (r.get("name") or "").strip()
            if not name:
                continue
            try:
                pos = (float(r["lat"]), float(r["lon"]))
            except (TypeError, ValueError, KeyError):
                pos = D.geocode_cached(f"{r.get('ort')}, Deutschland")
            if not pos:
                continue
            km = round(D.km_between(center, pos), 1)
            key = norm_name(name)
            if km <= radius and (key not in out or km < out[key]["km"]):
                out[key] = {"name": name, "city": r.get("ort") or None, "km": km, "lat": pos[0], "lon": pos[1],
                            "website": (r.get("webseite") or "").strip() or None,
                            "careers_url": (r.get("karriereseite") or "").strip() or None,
                            "size": "konzern", "source": "top", "info": "großer Arbeitgeber"}
    return dict(sorted(out.items(), key=lambda kv: kv[1]["km"]))


def search_patterns(profile: dict) -> list[str]:
    """ILIKE-Muster für Stellentitel: Rollen, ähnliche Jobtitel und Suchbegriffe, je als Teilwort."""
    out = []
    for t in role_context(profile.get("roles") or []) + role_variants(profile) + role_variants(profile, "search_terms"):
        t = re.sub(r"\s*\([^)]*\)", "", t or "").replace("%", "").replace("_", " ").strip()
        if len(t) >= 4:
            out.append(f"%{t}%")
    return list(dict.fromkeys(out))


def stored_employers(d: DB, profile: dict, center: tuple, radius: int) -> dict:
    """Firmen im Umkreis, deren Karriereseite der zentrale Abruf kürzlich gelesen hat und die dabei Stellen mit
    passendem Titel oder Berufsfeld hatten. Unabhängig von Branchen: so findet der Startscan für jeden Beruf, was
    schon in der Datenbank liegt, und muss diese Seiten nicht noch einmal lesen."""
    patterns, fields = search_patterns(profile), profile.get("fields") or []
    if not (patterns or fields):
        return {}
    since = (now() - timedelta(days=STORED_DAYS)).isoformat()
    try:
        rows = d.rpc("stored_matches", {"p_lat": center[0], "p_lon": center[1], "p_radius_km": radius,
                                        "p_patterns": patterns, "p_fields": fields, "p_since": since})
    except Exception as ex:  # noqa: BLE001
        print(f"  Gespeicherte Stellen übersprungen: {type(ex).__name__}")
        return {}
    if not rows:
        return {}
    by_id = {r["employer_id"]: r for r in rows}
    emps = get_in(d, "employers", "id", list(by_id), select="id,name,name_norm,city,website,careers_url,size")
    out = {}
    for e in emps:
        r = by_id[e["id"]]
        out[e["name_norm"]] = {"id": e["id"], "name": e["name"], "city": e.get("city"), "km": round(r["km"], 1),
                               "website": e.get("website"), "careers_url": e.get("careers_url"), "size": e.get("size"),
                               "hits": r["hits"], "info": f"{r['hits']} passende Stellen, z. B. {r['sample']}"[:120]}
    return dict(sorted(out.items(), key=lambda kv: (-kv[1]["hits"], kv[1]["km"])))


def role_research(profile: dict, center: tuple, radius: int, searches: int) -> dict:
    """KI-Recherche nach den Arbeitgeberarten des Berufs, mit Lage und Entfernung wie im Katalog."""
    place = profile["location"]
    out = {}
    for e in ai.research_employers(matching_profile(profile), [], searches=searches):
        key = norm_name(e["name"])
        if not key or C.AGENCY_PATTERN.search(e["name"]):
            continue
        pos = D.geocode_cached(f"{e.get('city') or place}, Deutschland")
        km = round(D.km_between(center, pos), 1) if pos else None
        if km is not None and km > max(radius, 25) * 1.2:
            continue
        out[key] = {"name": e["name"], "city": e.get("city") or None, "website": e.get("website") or None,
                    "careers_url": D.board_root(e.get("careers_url")) or None, "size": e.get("size") or None,
                    "km": km, "lat": pos[0] if pos else None, "lon": pos[1] if pos else None, "source": "ki",
                    "info": "; ".join(profile.get("employer_types") or [])[:120]}
    return out


def exa_research(d: DB, uid: str, profile: dict, sites: list[dict], radius: int) -> dict:
    """Ergänzende Arbeitgeberhinweise aus Exa; nur der bestehende Leser darf Stellen bestätigen."""
    if DRY or not sites or not ai.enabled() or not exa.enabled_for(uid):
        return {}
    p = matching_profile(profile)
    results = exa.search(d, uid, p, [s["name"] for s in sites])
    found = {}
    for row in ai.employers_from_exa(p, results):
        i = row.get("i")
        if type(i) is not int or not 0 <= i < len(results):
            continue
        name, city = ai.clean_name(row.get("name")), str(row.get("city") or "").strip()
        key = norm_name(name)
        if not key or not city or len(city) > 100 or C.AGENCY_PATTERN.search(name):
            continue
        pos = D.geocode_cached(f"{city}, Deutschland")
        if not pos:
            continue
        km = round(min(D.km_between(s["center"], pos) for s in sites), 1)
        if km > radius:
            continue
        url = results[i]["url"]
        if not D.public_url(url) or D.not_careers(url):
            continue
        parsed = urlparse(url)
        root = D.board_root(url)
        # Einzelanzeigen nie als dauerhafte Stellenübersicht speichern. ATS-Boards können
        # dagegen aus dem Original-Link deterministisch abgeleitet werden.
        careers = root if root != url or row.get("kind") == "listing" else None
        website = None if D.ATS_HOSTS.search(parsed.netloc) else f"{parsed.scheme}://{parsed.netloc}"
        entry = {"name": name, "city": city, "km": km, "lat": pos[0], "lon": pos[1],
                 "website": website, "careers_url": careers, "source": "exa", "info": results[i]["title"][:120]}
        if key not in found or (careers and not found[key].get("careers_url")):
            found[key] = entry
    print(f"  Exa: {len(found)} belegte Arbeitgeber in der Region; Stellen werden vom bestehenden Leser geprüft")
    return found


def research_catalog(d: DB, industries: list[str], profile: dict, center: tuple, radius: int) -> dict:
    """Branchen, die in dieser Region noch nicht recherchiert sind, mit je einer Websuche recherchieren und in den
    Katalog legen. Firmen, die der Katalog dort schon hat, nennt die KI nicht noch einmal: jede Suche bringt Neues."""
    place = profile["location"]

    def one(industry):
        try:
            known = [f["name"] for f in catalog_employers(d, [industry], center, radius).values()]
            found = ai.research_industry(industry, place, max(radius, 25), known, searches=1)
        except Exception as e:  # noqa: BLE001
            print(f"  Branchenrecherche übersprungen: {type(e).__name__}")
            return industry, None
        out = {}
        for e in found:
            key = norm_name(e["name"])
            if not key or C.AGENCY_PATTERN.search(e["name"]):
                continue
            pos = D.geocode_cached(f"{e.get('city') or place}, Deutschland")
            km = round(D.km_between(center, pos), 1) if pos else None
            if km is not None and km > max(radius, 25) * 1.2:
                continue
            out[key] = {"name": e["name"], "city": e.get("city") or None, "website": e.get("website") or None,
                        "careers_url": D.board_root(e.get("careers_url")) or None, "size": e.get("size") or None, "km": km,
                        "lat": pos[0] if pos else None, "lon": pos[1] if pos else None, "industries": [industry],
                        "source": "katalog", "info": industry}
        return industry, out

    result: dict = {}
    with ThreadPoolExecutor(max_workers=3) as ex:
        for industry, out in ex.map(one, industries):
            if out is None:
                continue  # KI nicht erreichbar: die Branche gilt nicht als recherchiert
            print(f"  Katalog: {len(out)} Firmen")
            if DRY:
                result |= out
                continue
            emps = ensure_employers(d, out)
            for key, f in out.items():  # schon bekannte Firmen um Branche und Lage ergänzen
                e = emps.get(key)
                if not e:
                    continue
                upd = {}
                if industry not in (e.get("industries") or []):
                    upd["industries"] = (e.get("industries") or []) + [industry]
                if e.get("lat") is None and f.get("lat") is not None:
                    upd |= {"lat": f["lat"], "lon": f["lon"]}
                if not e.get("size") and f.get("size"):
                    upd["size"] = f["size"]
                if upd:
                    d.patch("employers", f"id=eq.{e['id']}", upd)
            d.insert_ignore("catalog_runs", [{"industry": industry, "lat": center[0], "lon": center[1],
                                              "radius_km": max(radius, 25), "employers": len(out)}], "id")
            result |= {k: f for k, f in out.items() if f["km"] is None or f["km"] <= radius}
    return result


class LiveList:
    """Firmen des Nutzers während des Startscans: legt Zeilen an und meldet ihren Zustand sofort in die Datenbank."""

    def __init__(self, d: DB, uid: str, sid: str):
        self.d, self.uid, self.sid = d, uid, sid
        self.rows: dict[str, dict] = {}   # name_norm -> {employer, km, via, hint}
        self.canon: set[str] = set()
        self.lock = threading.Lock()
        self.free = not premium(d, uid)   # ohne Abo sind nur die ersten FREE_EMPLOYERS Firmen sichtbar
        self.visible = 0
        # selbst eingetragene Firmen behalten ihre eigene Karriereseite und werden nicht überschrieben;
        # Firmen, die die Person entfernt hat, kommen bei einem neuen Scan nicht wieder
        self.manual = set() if DRY else {r["employer_id"] for r in d.get(
            "user_employers", f"select=employer_id&user_id=eq.{uid}&or=(origin.eq.manual,active.eq.false)")}

    def add(self, found: dict, via: str, limit: int | None = None):
        """found: name_norm -> {name, city, plz, km, website?, careers_url?}."""
        fresh = {}
        for k, f in found.items():
            c = canon(k)
            if k not in self.rows and c not in self.canon:
                fresh[k] = f
                self.canon.add(c)
        if limit is not None:
            fresh = dict(list(fresh.items())[:max(limit, 0)])
        if not fresh:
            return 0
        emps = ensure_employers(self.d, fresh)
        links = []
        for k, f in fresh.items():
            e = emps.get(k)
            if not e or e["id"] in self.manual or e["id"] in {r["employer"]["id"] for r in self.rows.values()}:
                continue
            real = is_real_careers(e.get("careers_url"))  # im Bestand: der tägliche Abruf liest sie
            self.rows[k] = {"employer": e, "km": f.get("km"), "via": via, "hint": f.get("careers_url"),
                            "website": f.get("website") or e.get("website"),
                            "ok": real, "url": e["careers_url"] if real else None}
            locked = LOCK_FREE and self.free and self.visible >= FREE_EMPLOYERS
            self.visible += not locked
            links.append({"user_id": self.uid, "employer_id": e["id"], "origin": "scan", "active": True,
                          "distance_km": f.get("km"), "careers_status": "ok" if real else "queued",
                          "careers_url": e["careers_url"] if real else None,
                          "careers_note": None if real else "Karriereseite wird im Hintergrund gesucht",
                          "found_via": via, "updated_at": now().isoformat(), "locked": locked})
        if not DRY:
            # in kleinen Gruppen, damit die Liste im Dashboard sichtbar wächst
            for i in range(0, len(links), 20):
                self.d.upsert("user_employers", links[i:i + 20], "user_id,employer_id")
                time.sleep(0.25)
        update_scan(self.d, self.sid, employers_found=len(self.rows))
        return len(links)

    def set(self, key: str, **values):
        if DRY:
            return
        e = self.rows[key]["employer"]
        self.d.patch("user_employers", f"user_id=eq.{self.uid}&employer_id=eq.{e['id']}",
                     values | {"updated_at": now().isoformat()})


def url_key(url: str) -> str:
    """Vergleichsschlüssel einer Karriereseite. Die Query bleibt, weil manche Systeme die Firma darin führen
    (SuccessFactors: ?company=…)."""
    u = urlparse(url.strip().lower())
    return u.netloc.removeprefix("www.") + u.path.rstrip("/") + ("?" + u.query if u.query else "")


def merge_same_careers(d: DB, uid: str, live: "LiveList") -> int:
    """Firmen, deren Karriereseite dieselbe ist (Siemens / Siemens Mobility, TDK / Epcos, mehrere TUM-Einträge),
    nur einmal in der Liste führen. Es bleibt die zuerst gefundene (Wunschfirma, Top-Liste, Katalog, Jobbörse, KI)."""
    first: dict[str, str] = {}
    drop = []
    for k, r in live.rows.items():
        if not r.get("ok") or not r.get("url"):
            continue
        key = url_key(r["url"])
        if key in first:
            drop.append(k)
        else:
            first[key] = k
    for k in drop:
        e = live.rows.pop(k)["employer"]
        if not DRY:
            d.delete("user_employers", f"user_id=eq.{uid}&employer_id=eq.{e['id']}&origin=eq.scan")
    if drop and not DRY:
        update_scan(d, live.sid, employers_found=len(live.rows))
    return len(drop)


def recheck_hits(d: DB, uid: str, profile: dict, hits: list) -> set[str]:
    """Teil 2 des Startscans: Anzeigentexte der obersten RECHECK_MAX Treffer lesen, die noch niemand gelesen hat (einmal
    je Stelle für alle); schon gelesene Anzeigen zählen nicht mit und werden alle geprüft.
    Verlangt eine Stelle mehr Berufsjahre, als die Person gewählt hat, verschwindet sie wieder aus der Liste, wie es
    die Prüfung mit Anzeigentext gleich getan hätte."""
    info = read_details(d, [h[0] for h in hits], max_new=RECHECK_MAX)
    levels = profile.get("experience_levels")
    drop = [h[0] for h in hits if not years_ok((info.get(h[0].url) or {}).get("years"), levels)]
    if drop and not DRY:
        t = now().isoformat()
        d.upsert("posting_verdicts", [{"user_id": uid, "posting_url": j.url, "fits": False, "checked_at": t,
                                       "reason": f"verlangt {info[j.url]['years']} Jahre"} for j in drop],
                 "user_id,posting_url")
        for j in drop:
            d.delete("user_postings", f"user_id=eq.{uid}&posting_url=eq.{quote(j.url, safe='')}"
                                      f"&origin=eq.startscan&status=in.(neu,gesehen)")
    print(f"  Hintergrund: {len(drop)} Treffer verlangen laut Anzeige mehr Erfahrung, entfernt")
    return {j.url for j in drop}


def background_employers(d: DB, profile: dict, live: "LiveList", jobs: list, later: list, max_emp: int, exa_job=None):
    """Teil 2 des Startscans, nachdem die Person ihr Ergebnis hat: Firmen der KI-Recherche übernehmen und für Firmen
    ohne bekannte Karriereseite die Seite über ihre Webseite suchen (ohne KI, kostenlos). Was dann noch fehlt, sucht
    der zentrale Abruf in den nächsten Tagen mit KI (repair_missing). Stellen werden hier nicht gelesen: was gefunden wird, steht danach im
    Bestand, der nächste tägliche Abruf liest es und der nächste regelmäßige Lauf schickt neue passende Stellen."""
    t0 = time.time()
    for job in jobs:
        try:
            extra = screen(profile, job.result(timeout=600))
            before = set(live.rows)
            via = "exa" if job is exa_job else "ki"
            added = live.add(extra, via, limit=max_emp - len(live.rows))
            if via == "exa":
                print(f"  Exa: {added} zusätzliche Firmen nach Abgleich mit den anderen Quellen")
            later += [k for k in live.rows if k not in before and not live.rows[k].get("ok")]
        except Exception as ex:  # noqa: BLE001
            print(f"  KI-Recherche übersprungen: {type(ex).__name__}")
    print(f"  Hintergrund: {len(later)} Firmen ohne bekannte Karriereseite ({time.time() - t0:.0f}s)")
    queued = "Wird beim nächsten täglichen Abruf gelesen"

    def handle(key):
        r = live.rows[key]
        e = r["employer"]
        live.set(key, careers_status="searching")
        res = resolve_careers({"name": e["name"], "website": r["website"], "logo_url": e.get("logo_url"),
                               "careers_url": r["hint"] or e.get("careers_url")})
        r["res"] = res
        r["url"], r["ok"] = res["careers_url"], res["ok"]
        emp_update = {k: v for k, v in (("website", res["website"]), ("logo_url", res["logo_url"])) if v and not e.get(k)}
        status = "ok" if res["ok"] else ("error" if res["careers_url"] else "missing")
        live.set(key, careers_status=status, careers_url=res["careers_url"],
                 careers_note=queued if res["ok"] else
                 (res["note"] or ("Karriereseite noch nicht gefunden, wir suchen weiter" if status == "missing" else None)))
        if res["ok"] and not is_real_careers(e.get("careers_url")):
            emp_update["careers_url"] = res["careers_url"]
        if not res["ok"]:
            emp_update["careers_site_checked_at"] = now().isoformat()  # nächster Schritt: KI im zentralen Abruf
        if emp_update and not DRY:
            d.patch("employers", f"id=eq.{e['id']}", emp_update)

    def safe_handle(key):
        try:  # eine kaputte Adresse darf nicht alles abbrechen: nur diese Firma fällt aus
            handle(key)
        except Exception as ex:  # noqa: BLE001
            print(f"  Karriereseite: Fehler {type(ex).__name__}")
            live.set(key, careers_status="error", careers_note="Karriereseite konnte nicht geprüft werden")

    with ThreadPoolExecutor(max_workers=8) as ex:
        list(ex.map(safe_handle, later))

    found = sum(1 for k in later if live.rows[k].get("ok"))
    print(f"  Hintergrund: {found} von {len(later)} Karriereseiten gefunden, im Bestand für den täglichen Abruf "
          f"({time.time() - t0:.0f}s)")


def browser_ready(wait: int = 300) -> bool:
    """Ist der Browser benutzbar? Im Startscan-Workflow installiert er sich parallel (SCAN_BROWSER_READY: Datei, die
    nach der Installation entsteht); darauf höchstens `wait` Sekunden warten. Lokal: installiert oder nicht."""
    flag = os.environ.get("SCAN_BROWSER_READY")
    if not flag:
        return has_browser()
    end = time.time() + wait
    while not os.path.exists(flag) and time.time() < end:
        time.sleep(5)
    return os.path.exists(flag) and has_browser()


RESEARCH_WAIT = 180   # Sekunden ab Start des Startscans, die das Ergebnis höchstens auf die KI-Recherche wartet
NEW_PAGES_MAX = 80    # so viele noch nie gelesene Karriereseiten liest Teil 3 des Startscans höchstens


def read_new_pages(d: DB, uid: str, profile: dict, feed: "HitFeed", places: dict, free: bool):
    """Teil 3 des Startscans, nach dem Ergebnis: Karriereseiten der Firmenliste, die noch nie gelesen wurden (neu aus
    Recherche und Katalog), gleich lesen, wie es der tägliche Abruf täte, und passende Stellen ins Dashboard. Den
    Browser installiert der Workflow parallel zum Scan (browser_ready); ohne ihn nur Seiten, die ohne gehen. Ohne
    KI-Nachlesen leerer Seiten: das macht der tägliche Abruf.
    Gespeichert werden nur Lesungen ohne Fehler und mit Stellen; alles andere bleibt für den täglichen Abruf liegen."""
    t0 = time.time()
    browser = browser_ready()
    mine = d.get("user_employers", "select=employer_id,careers_url,careers_status,found_via,employers(id,name,careers_url,"
                                   "website,logo_url,city,baseline_at,crawler_count,size,source,crawler_status,"
                                   f"crawler_checked_at)&user_id=eq.{uid}&active=eq.true&careers_status=eq.ok")
    todo = [m for m in mine if m["employers"] and m.get("careers_url") == m["employers"].get("careers_url")
            and not m["employers"].get("crawler_checked_at") and is_real_careers(m["careers_url"])
            and not D.not_careers(m["careers_url"])
            and (browser or not any(detect(p.strip()) in ("workday", "browser")
                                    for p in m["careers_url"].split("|") if p.strip()))]
    # Neu entdeckte Exa-Arbeitgeber nach dem ersten Ergebnis bevorzugt live bestätigen.
    todo.sort(key=lambda m: m.get("found_via") != "exa")
    todo = todo[:NEW_PAGES_MAX]
    if not todo:
        return
    employers = {m["employer_id"]: m["employers"] for m in todo}
    url_to_eids: dict[str, list] = {}
    for m in todo:
        url_to_eids.setdefault(m["careers_url"], []).append(m["employer_id"])
    pages = read_pages([(m["careers_url"], m["employers"]["name"]) for m in todo], use_browser=browser, depth=2)
    good = {u: r for u, r in pages.items() if r[0] and not [x for x in r[2] if not x.startswith("INFO")]}
    shared = german_places(d, budget=300)
    place_pages(shared, good)
    save_places(d, shared)
    save_pages(d, good, url_to_eids, employers, set())
    city_of = {m["careers_url"]: m["employers"].get("city") for m in todo}
    spread = spread_lists({u: r[0] for u, r in good.items()}, profile, places, city_of)
    cands = []
    for url, (jobs, _kind, _errs) in good.items():
        for j in jobs:
            if j.title and j.url:
                c = classify(j, profile, places, city_of.get(url), url in spread)
                if c:
                    cands.append((j, *c))
    before = len(feed.hits)
    before_urls = {h[0].url for h in feed.hits}
    feed.add([], cands)
    hits = feed.finish()
    exa_pages = {m["careers_url"] for m in todo if m.get("found_via") == "exa"}
    if exa_pages:
        exa_urls = {j.url for u, r in good.items() if u in exa_pages for j in r[0]}
        count = sum(j.url in exa_urls and j.url not in before_urls for j, _sc, _n in hits)
        print(f"  Exa: {count} neue bestätigte Originaltreffer aus Exa-Firmen nach Orts-, Rollen- und Dublettenprüfung")
    if not DRY:
        t = now().isoformat()
        d.upsert("user_employers", [
            {"user_id": uid, "employer_id": eid, "updated_at": t,
             "careers_note": (plural(len(good[url][0]), "offene Stelle", "offene Stellen") if url in good
                              else "Wird beim nächsten täglichen Abruf gelesen")}
            for url, eids in url_to_eids.items() for eid in eids], "user_id,employer_id")
        if free and LOCK_FREE:
            lock_employers(d, uid)
    print(f"  Hintergrund: {len(good)} von {len(todo)} neuen Karriereseiten gelesen, "
          f"{len(hits) - before} weitere Treffer ({time.time() - t0:.0f}s)")
    return hits


def start_scan(d: DB, scan: dict):
    sid, uid = scan["id"], scan["user_id"]
    print("Startscan gestartet")
    t0 = time.time()
    used0 = dict(ai.USAGE)
    update_scan(d, sid, status="running", step=0, phase=PHASES[0], started_at=now().isoformat(), error=None)
    try:
        profile = d.get("search_profiles", f"user_id=eq.{uid}")[0]
        email = auth_email(d, uid)
        radius = profile.get("radius_km") or 25
        center = profile_center(profile)
        if center and not DRY and not (profile.get("lat") and profile.get("lon")):
            d.patch("search_profiles", f"user_id=eq.{uid}", {"lat": center[0], "lon": center[1]})
        live = LiveList(d, uid, sid)
        if not DRY:  # Neustart: Firmen und Treffer des letzten Startscans verwerfen. Bleiben: selbst eingetragene
            # und entfernte Firmen, gemerkte und ausgeblendete Stellen sowie Treffer aus regelmäßigen Läufen
            d.delete("user_employers", f"user_id=eq.{uid}&origin=eq.scan&active=eq.true")
            d.delete("user_postings", f"user_id=eq.{uid}&origin=eq.startscan&status=in.(neu,gesehen)")
            d.delete("posting_verdicts", f"user_id=eq.{uid}")

        # 1 Firmen finden. Reihenfolge in der Liste: Wunschfirmen, Top-Arbeitgeber, Firmenkatalog der Region
        #   (Branchen), Jobbörse der Arbeitsagentur (schreiben gerade passende Stellen aus), neue KI-Recherche. Alles
        #   außer Wunschfirmen prüft die KI gegen Rollen, Branchen und Größe. Wikidata und OpenStreetMap sind seit
        #   2026-12-06 raus: zusammen 1–2 Treffer je Startscan für ein Viertel der Firmenliste.
        industries = profile.get("industries") or []
        if ai.enabled() and not (profile.get("role_variants") and profile.get("search_terms")
                                 and profile.get("employer_types")):
            try:
                plan = ai.role_plan(role_context(profile.get("roles") or []))
                profile |= {"role_variants": plan["titles"], "search_terms": plan["terms"],
                            "employer_types": plan["employer_types"]}
                print(f"  Ähnliche Jobtitel: {len(plan['titles'])}")
                print(f"  Suchbegriffe: {len(plan['terms'])}")
                print(f"  Arbeitgeberarten: {len(plan['employer_types'])}")
                if not DRY:
                    d.patch("search_profiles", f"user_id=eq.{uid}", {
                        "role_variants": plan["titles"], "search_terms": plan["terms"],
                        "employer_types": plan["employer_types"]})
            except Exception as ex:  # noqa: BLE001
                print(f"  Suchplan übersprungen: {type(ex).__name__}")
        ensure_fields(d, uid, profile)

        # Suchorte: Hauptort und bis zu 2 weitere, gleicher Umkreis. Die Jobbörse läuft je Ort. Die KI-Websuchen sind
        # auf START_SEARCHES je Startscan begrenzt, egal wie viele Orte und Branchen: Ein Startscan soll 5 bis 10 Cent
        # kosten. Mehr Firmen bringen danach die wöchentliche Suche und der zentrale Abruf (central_search).
        sites = [x for x in profile_sites(profile) if x["center"]]
        if len(sites) > 1:
            print(f"  Suchorte: {len(sites)}")
        max_emp = MAX_EMPLOYERS + 100 * (len(sites) - 1) if sites else MAX_EMPLOYERS
        use_exa = not DRY and bool(sites) and ai.enabled() and exa.enabled_for(uid)
        bg = ThreadPoolExecutor(max_workers=3 if use_exa else 2)
        research_jobs, role_jobs = [], []
        exa_job = bg.submit(exa_research, d, uid, profile, sites, radius) if use_exa else None
        searching = sites if ai.enabled() else []
        # vom Beruf aus: Arbeitgeberarten statt Branchen (Arbeitsmedizin -> arbeitsmedizinische Dienste)
        extra_sites = max(0, len(searching) - 1)
        first = ROLE_SEARCHES if industries else START_SEARCHES - extra_sites
        for n, site in enumerate(searching):
            role_jobs.append(bg.submit(role_research, site_profile(profile, site), site["center"], radius,
                                       max(1, first) if n == 0 else 1))
        # Branchen, die in dieser Region noch nicht recherchiert sind, je eine Suche, Hauptort zuerst
        left = START_SEARCHES - ROLE_SEARCHES - extra_sites
        for n, site in enumerate(searching if industries else []):
            c = site["center"]
            todo = [i for i in industries if DRY or not catalog_covered(d, i, c, radius)][:max(0, left)]
            if todo:
                left -= len(todo)
                print(f"  Neue Recherche (Suchort {n + 1}): {len(todo)} Branchen")
                research_jobs.append(bg.submit(research_catalog, d, todo, site_profile(profile, site), c, radius))
        reserve = 80 if (research_jobs or role_jobs or exa_job) else 0

        wish = {norm_name(n): {"name": n.strip(), "source": "user"} for n in (profile.get("wish_companies") or [])
                if norm_name(n)}
        if wish:
            live.add(wish, "wunsch")

        update_scan(d, sid, step=1, phase="Top-Arbeitgeber in deiner Nähe werden geprüft")
        top = near_union(*[top_employers(x["center"], radius) for x in sites])
        if top:
            top = screen(profile, top)
            print(f"  Top-Arbeitgeber im Umkreis: {len(top)} passen")
            live.add(top, "top")

        if sites:
            update_scan(d, sid, step=1, phase="Gespeicherte Stellen deiner Region werden durchsucht")
            stored = near_union(*[stored_employers(d, profile, x["center"], radius) for x in sites])
            if stored:
                stored = screen(profile, stored)
                print(f"  Gespeicherte Stellen: {len(stored)} Firmen mit passenden Stellen")
                live.add(stored, "speicher", limit=min(STORED_MAX * len(sites), max_emp - reserve - len(live.rows)))

        if industries and sites:
            update_scan(d, sid, step=1, phase="Firmenkatalog deiner Region wird durchsucht")
            cat = screen(profile, near_union(*[catalog_employers(d, industries, x["center"], radius) for x in sites]))
            live.add(cat, "katalog", limit=max_emp - reserve - len(live.rows))

        update_scan(d, sid, step=1, phase="Jobs der Arbeitsagentur werden gelesen")
        aa_jobs, found, places, errors = aa_for_profile(profile, pages=AA_PAGES)
        if not aa_jobs and errors:
            print("  Jobbörse nicht erreichbar")
        sample = {}
        for j in aa_jobs:
            sample.setdefault(norm_name(j.company or ""), j.title)
        for k, f in found.items():
            f["info"] = f"schreibt aus: {sample.get(k, '')}"[:120]
        aa_keep = screen(profile, dict(sorted(found.items(), key=lambda kv: kv[1].get("km") or 999)))
        rejected = set(found) - set(aa_keep)
        print(f"  Arbeitsagentur: {len(found)} Firmen, {len(aa_keep)} passen")
        live.add(aa_keep, "arbeitsagentur", limit=max_emp - reserve - len(live.rows))

        # KI-Recherche (Websuche): ihre Firmen gehören zum Ergebnis, sonst sieht die Person nur einen Bruchteil.
        #   Gewartet wird höchstens RESEARCH_WAIT ab Start; was dann noch fehlt, übernimmt Teil 2 im Hintergrund.
        pending = research_jobs + role_jobs + ([exa_job] if exa_job is not None else [])
        if pending:
            update_scan(d, sid, step=1, phase="KI-Agenten suchen im Web nach Firmen in deiner Nähe")
        for job in list(pending):
            left = t0 + RESEARCH_WAIT - time.time()
            if left <= 0:
                break
            try:
                extra = screen(profile, job.result(timeout=left))
            except TimeoutError:
                break
            except Exception as ex:  # noqa: BLE001
                print(f"  KI-Recherche übersprungen: {type(ex).__name__}")
                pending.remove(job)
                continue
            pending.remove(job)
            via = "exa" if job is exa_job else "ki"
            added = live.add(extra, via, limit=max_emp - len(live.rows))
            if via == "exa":
                print(f"  Exa: {added} zusätzliche Firmen nach Abgleich mit den anderen Quellen")
        if pending:
            print(f"  KI-Recherche nach {RESEARCH_WAIT}s noch nicht fertig: Rest im Hintergrund")
        print(f"  {len(live.rows)} Firmen ({time.time() - t0:.0f}s)")

        # 2 Karriereseiten: nur, was unser Bestand schon kennt. Bis zum Ergebnis wird keine Seite live gelesen. Firmen
        #   ohne bekannte Karriereseite sucht Teil 2 nach dem Ergebnis im Hintergrund, Teil 3 liest neue Seiten dann.
        keys = list(live.rows)
        later = [k for k in keys if not live.rows[k].get("ok")]
        update_scan(d, sid, step=2, phase=PHASES[2], pages_total=len(keys), pages_read=len(keys))
        merged = merge_same_careers(d, uid, live)
        print(f"  {len(keys) - len(later)} Firmen mit bekannter Karriereseite, {len(later)} für den Hintergrund, "
              f"{merged} doppelte zusammengefasst ({time.time() - t0:.0f}s)")

        # 3 Stellen aus der Datenbank: letzte Lesung des täglichen Abrufs
        if not DRY:
            mine = d.get("user_employers", f"select=employer_id,careers_url,careers_status,employers(id,name,city,careers_url,website,size,crawler_status,crawler_checked_at,crawler_count)"
                                            f"&user_id=eq.{uid}&active=eq.true")
        else:
            mine = [{"employer_id": r["employer"]["id"], "careers_url": r.get("url"),
                     "careers_status": "ok" if r.get("ok") else "queued", "employers": r["employer"]}
                    for r in live.rows.values()]
        readable = [m for m in mine if m["careers_status"] == "ok" and m.get("careers_url")]
        by_norm = {norm_name(m["employers"]["name"]): {**m["employers"], "careers_url": m.get("careers_url")
                                                        if m["careers_status"] == "ok" else m["employers"].get("careers_url")}
                   for m in mine}
        known = [m for m in readable if m["employers"].get("crawler_checked_at")
                 and m["careers_url"] == m["employers"].get("careers_url")]
        city_of = {m["careers_url"]: m["employers"].get("city") for m in known}
        update_scan(d, sid, step=3, phase=PHASES[3], pages_total=len(known), pages_read=0)
        free = not premium(d, uid)
        feed = HitFeed(d, uid, profile, free)

        # Stellen der Jobbörse sind schon da: sofort auswählen und zeigen
        rows, cands = [], []
        for j in aa_jobs:
            e = by_norm.get(norm_name(j.company))
            rows.append(posting_row(j, e["id"] if e else None, e))
            if norm_name(j.company or "") in rejected:
                continue  # Firma passt nicht zu Branche oder Rolle
            c = classify(j, profile, places, e.get("city") if e else None)
            if c:
                cands.append((j, *c))
        feed.add(rows, cands)
        update_scan(d, sid, postings_found=len(feed.hits))

        def on_batch(batch: dict):
            cands = []
            for url, (jobs, _kind, _errs) in batch.items():
                for j in jobs:
                    if j.title and j.url:
                        c = classify(j, profile, places, city_of.get(url), url in spread)
                        if c:
                            cands.append((j, *c))
            feed.add([], cands)
            update_scan(d, sid, postings_found=len(feed.hits))

        stored = cached_jobs(d, [m["employers"] for m in known]) if known else {}
        spread = spread_lists(stored, profile, places, city_of)
        items = list(stored.items())
        for i in range(0, len(items), 40):
            on_batch({u: (jobs, "gespeichert", []) for u, jobs in items[i:i + 40]})
            update_scan(d, sid, pages_read=min(i + 40, len(items)))
        n_read = len(stored)
        print(f"  {n_read} Karriereseiten aus dem Bestand ({sum(len(v) for v in stored.values())} Stellen, "
              f"{time.time() - t0:.0f}s)")
        if not DRY:  # Hinweis je Firma in einem Rutsch (einzeln wären es Hunderte Anfragen)
            notes = []
            for m in readable:
                url = m["employers"].get("careers_url")
                if m in known and url in stored:
                    note = (plural(len(stored[url]), "offene Stelle", "offene Stellen") if stored[url]
                            else "Gerade keine offenen Stellen erkannt")
                else:
                    note = "Wird beim nächsten täglichen Abruf gelesen"
                notes.append({"user_id": uid, "employer_id": m["employer_id"], "careers_note": note,
                              "updated_at": now().isoformat()})
            d.upsert("user_employers", notes, "user_id,employer_id")

        # 4 Auswahl
        update_scan(d, sid, step=4, phase=PHASES[4])
        hits = feed.finish()
        # Wer während des Scans abonniert, sieht gesperrte Zeilen sofort (RLS); Mail ohne Werbung fürs Abo
        free = free and not premium(d, uid)
        if free and LOCK_FREE:
            lock_employers(d, uid)
        update_scan(d, sid, postings_found=len(hits))

        # 5 Mail
        update_scan(d, sid, step=5, phase=PHASES[5])
        n_ok = n_read
        shown = FREE_JOBS if free and LOCK_FREE else 20
        top = hits[:shown]
        subject = f"Dein Startscan: {plural(len(hits), 'passende Stelle', 'passende Stellen')}"
        preheader = (f"{plural(len(mine), 'Firma', 'Firmen')} in deiner Region gefunden, "
                     f"bei {n_ok} die Karriereseite gelesen.")
        intro = (f"Im Umkreis von {radius} km um {profile['location']} haben wir {plural(len(mine), 'Firma', 'Firmen')} "
                 f"gefunden und bei {n_ok} die Karriereseite gelesen. "
                 f"{plural(len(hits), 'Stelle passt', 'Stellen passen')} gerade zu deinem Profil."
                 + (" Weitere Firmen in deiner Region prüfen wir im Hintergrund; neue passende Stellen dort schicken "
                    "wir dir mit der nächsten Mail." if later else ""))
        freq = SCHEDULE_TEXT.get(FREE_FREQUENCY if free else profile.get("frequency"), "regelmäßig")
        footer = (f"Du bekommst diese Mail, weil du einen Startscan bei Stellen-Scan gemacht hast. Ab jetzt prüfen wir "
                  f"deine Firmen {freq} und schreiben dir nur, wenn es neue passende Stellen gibt.")
        if free and not LOCK_FREE:
            upsell = ("Öfter als einmal pro Woche?",
                      f"Kostenlos prüfen wir deine {len(mine)} Firmen jede Woche und schicken dir freitags neue, passende "
                      "Stellen. Mit dem Abo kommt die Mail jeden Tag unter der Woche, auf Wunsch seltener.", "/dashboard/abo")
        elif free and len(hits) > FREE_JOBS:
            upsell = (f"{plural(len(hits) - FREE_JOBS, 'weitere Stelle wartet', 'weitere Stellen warten')} auf dich",
                      f"Mit dem Abo siehst du alle {len(hits)} passenden Stellen und alle {len(mine)} Firmen. Danach "
                      "prüfen wir deine Firmen regelmäßig und schicken dir nur neue, passende Stellen.", "/dashboard/abo")
        else:
            upsell = ("Ab jetzt nichts mehr verpassen",
                      f"Wir prüfen deine {len(mine)} Firmen regelmäßig und schicken dir nur neue, passende Stellen. "
                      "Oft bevor sie in den Jobportalen stehen.", "/dashboard/abo")
        if email and not profile.get("mail_off"):
            unsub = unsubscribe_url(profile)
            send_mail(email, subject, mail_html(
                f"{plural(len(hits), 'passende Stelle', 'passende Stellen')} in deiner Region", intro,
                [(j, note) for j, _sc, note in top], footer, status="Startscan fertig",
                cta=(f"Alle {len(hits)} im Dashboard ansehen" if len(hits) > shown else "Im Dashboard ansehen",
                     "/dashboard"),
                upsell=upsell if free else None, more=max(0, len(hits) - shown), preheader=preheader,
                unsubscribe=unsub), unsub)
        if not DRY:
            nxt = next_scan_at(FREE_FREQUENCY if free else profile.get("frequency"))
            d.patch("search_profiles", f"user_id=eq.{uid}",
                    {"places": [{"ort": k, "km": v} for k, v in sorted(places.items(), key=lambda x: x[1])[:400]],
                     "last_scan_at": now().isoformat(), "next_scan_at": nxt.isoformat()})
        update_scan(d, sid, status="done", phase="Hintergrundprüfung", finished_at=now().isoformat())
        print(f"  Fertig: {len(mine)} Firmen, {n_ok} Karriereseiten, {len(hits)} Treffer ({time.time() - t0:.0f}s)")
        try:  # Teil 2: das Ergebnis steht, die Person wartet nicht mehr
            dropped = recheck_hits(d, uid, profile, hits)
            if dropped:
                feed.hits = [h for h in feed.hits if h[0].url not in dropped]
                hits = feed.finish()
                update_scan(d, sid, postings_found=len(hits))
        except Exception as ex:  # noqa: BLE001
            print(f"  Hintergrund: Anzeigen nicht nachgeprüft: {type(ex).__name__}")
        try:
            background_employers(d, profile, live, pending, later, max_emp, exa_job=exa_job)
        except Exception as ex:  # noqa: BLE001
            print(f"  Hintergrund: Fehler {type(ex).__name__}")
        try:  # Teil 3: Karriereseiten, die noch nie gelesen wurden, gleich lesen statt erst im täglichen Abruf
            new_hits = read_new_pages(d, uid, profile, feed, places, free)
            if new_hits is not None:
                update_scan(d, sid, postings_found=len(new_hits))
            if free and LOCK_FREE:
                lock_employers(d, uid)
        except Exception as ex:  # noqa: BLE001
            print(f"  Hintergrund: neue Karriereseiten nicht gelesen: {type(ex).__name__}")
        bg.shutdown(wait=False)
        update_scan(d, sid, phase="Fertig")
        print(f"  Hintergrund fertig ({time.time() - t0:.0f}s)")
    except Exception as e:  # noqa: BLE001
        print(f"  Fehler: {type(e).__name__}")
        update_scan(d, sid, status="failed", error=str(e)[:300], finished_at=now().isoformat())
    finally:
        print(f"  {ai_cost(used0)} ({time.time() - t0:.0f}s)")


def ai_cost(before: dict) -> str:
    """Verbrauch seit `before` für das Protokoll. Preise je 1 Mio. Tokens in US-Dollar aus AI_PRICE_IN / AI_PRICE_OUT
    (Preisliste des Anbieters); ohne Preise nur die Tokens."""
    t_in = ai.USAGE["in"] - before.get("in", 0)
    t_out = ai.USAGE["out"] - before.get("out", 0)
    text = f"KI-Verbrauch: {t_in:,} Tokens rein, {t_out:,} raus".replace(",", ".")
    text += f", {ai.USAGE['web'] - before.get('web', 0)} Websuchen"
    try:
        p_in, p_out = float(os.environ["AI_PRICE_IN"]), float(os.environ["AI_PRICE_OUT"])
        text += f", etwa {(t_in * p_in + t_out * p_out) / 1e6:.2f} $"
    except (KeyError, ValueError):
        pass
    return text


# Kostenlos (ohne Abo), seit 2026-12-20 wieder mit Sperre (LOCK_FREE): Vom Startscan sind die besten FREE_JOBS Stellen
# und FREE_EMPLOYERS Firmen sichtbar, der Rest gesperrt. Freitags kommt eine Mail mit den FREE_MAIL_JOBS besten neuen
# Stellen; weitere neue Stellen dieses Laufs werden gesperrt gespeichert (mit Abo sofort sichtbar).
# Gesperrte Zeilen gibt die Datenbank nur mit Abo heraus (RLS mit is_premium). LOCK_FREE = False: alles sichtbar.
LOCK_FREE = True
FREE_FREQUENCY = "weekly"   # Rhythmus ohne Abo: freitags
FREE_JOBS = 10        # mit LOCK_FREE: so viele Stellen des Startscans sind sichtbar
FREE_EMPLOYERS = 15   # mit LOCK_FREE: so viele Firmen des Startscans sind sichtbar (selbst eingetragene immer)
FREE_MAIL_JOBS = 3    # mit LOCK_FREE: so viele neue Stellen je Freitags-Mail sind sichtbar


def premium(d: DB, uid: str) -> bool:
    """Abo aktiv oder Freizugang. Gesperrte Zeilen gibt die Datenbank nur dann heraus (RLS mit is_premium)."""
    if DRY:
        return True
    rows = d.get("subscriptions", f"select=status,comp&user_id=eq.{uid}")
    return bool(rows) and (bool(rows[0].get("comp")) or rows[0].get("status") in ACTIVE)


def rank_hits(hits: list) -> list:
    """Fachliche Passung zuerst; bei gleicher Passung Aktualität und Originalquelle bevorzugen."""
    def key(h):
        j, sc, _n = h
        return (-sc, not is_fresh(j), j.source == "Arbeitsagentur",
                -(j.posted.toordinal() if j.posted else date.today().toordinal()), j.url)
    return sorted(hits, key=key)


def _berlin_offset(t: datetime) -> timedelta:
    """Abstand deutscher Zeit zu UTC: Sommerzeit vom letzten Sonntag im März bis zum letzten im Oktober, je 1 Uhr UTC."""
    def last_sunday(month: int) -> datetime:
        d = datetime(t.year, month, 31, 1, tzinfo=timezone.utc)
        return d - timedelta(days=(d.weekday() + 1) % 7)
    return timedelta(hours=2 if last_sunday(3) <= t < last_sunday(10) else 1)


def next_scan_at(frequency: str | None, after: datetime | None = None) -> datetime:
    """Nächster Prüftermin (UTC): um SCAN_HOUR Uhr deutscher Zeit am nächsten Tag des Abos, frühestens eine Stunde
    nach `after`, damit ein Lauf kurz vor 18 Uhr nicht gleich noch einmal fällig ist."""
    after = after or now()
    days = SCAN_DAYS.get(frequency or "every3", SCAN_DAYS["every3"])
    local = after + _berlin_offset(after)
    for i in range(9):
        day = (local + timedelta(days=i)).date()
        if day.weekday() not in days:
            continue
        guess = datetime(day.year, day.month, day.day, SCAN_HOUR, tzinfo=timezone.utc)
        at = guess - _berlin_offset(guess - timedelta(hours=1))
        if at > after + timedelta(hours=1):
            return at
    return after + timedelta(days=7)


class HitFeed:
    """Treffer des Startscans schubweise auswählen und eintragen, damit das Dashboard sie schon während des Lesens
    zeigt. Die erste Auswahl ist vorläufig; beim Abschluss werden die besten FREE_JOBS freigeschaltet.
    Gemerkte und ausgeblendete Stellen sowie Treffer früherer regulärer Scans werden nicht umgesperrt."""

    def __init__(self, d: DB, uid: str, profile: dict, free: bool):
        self.d, self.uid, self.profile, self.free = d, uid, profile, free
        self.hits: list = []            # eingetragene Treffer (Job, score, Hinweis)
        self.locked: dict[str, bool] = {}
        self.budget = JUDGE_MAX         # so viele Stellen darf die KI im ganzen Startscan noch prüfen

    def add(self, rows: list[dict], cands: list):
        store_postings(self.d, rows)
        if not cands:
            return
        # Nur Stellen prüfen, die nicht schon (über eine andere Quelle) eingetragen sind
        alive = {id(h) for h in dedupe(self.hits + cands)}
        new = [h for h in cands if id(h) in alive]
        stats: dict = {}
        # Startscan: Anzeigentexte nur, soweit schon gelesen; der Rest wird nach dem Ergebnis nachgeprüft
        passed = judge(self.d, self.uid, self.profile, new, self.budget, stats, fetch=False)
        self.budget = max(0, self.budget - stats.get("checked", 0))
        # Erst den Standort bestätigen: eine unpassende Originalanzeige darf keinen gültigen Treffer verdrängen.
        passed = drop_far(self.d, self.uid, self.profile, passed, locate(self.d, [h[0].url for h in passed]))
        # Dieselbe Anzeige von der Karriereseite ersetzt die aus der Jobbörse
        keep = {id(h) for h in dedupe(self.hits + passed)}
        gone = [h for h in self.hits if id(h) not in keep]
        added = rank_hits([h for h in passed if id(h) in keep])
        visible = sum(1 for h in self.hits if id(h) in keep and not self.locked[h[0].url])
        if not DRY:
            for h in gone:
                self.d.delete("user_postings", f"user_id=eq.{self.uid}&posting_url=eq.{quote(h[0].url, safe='')}"
                              "&origin=eq.startscan&status=in.(neu,gesehen)")
        rows, t = [], now()
        for i, (j, sc, note) in enumerate(added):
            lk = LOCK_FREE and self.free and visible >= FREE_JOBS
            visible += not lk
            self.locked[j.url] = lk
            rows.append({"user_id": self.uid, "posting_url": j.url, "status": "neu" if is_fresh(j) else "gesehen",
                         "origin": "startscan", "score": sc, "match_note": note or None,
                         "found_at": (t - timedelta(milliseconds=i)).isoformat(), "locked": lk})
        if rows and not DRY:
            self.d.insert_ignore("user_postings", rows, "user_id,posting_url")
        self.hits = [h for h in self.hits if id(h) in keep] + added

    def finish(self) -> list:
        """Quellenübergreifende Auswahl; auch später gefundene Originalanzeigen können in die Top 10 wechseln."""
        hits = rank_hits(self.hits)
        if not hits:
            return []
        existing = {} if DRY else {r["posting_url"]: r for r in get_in(
            self.d, "user_postings", "posting_url", [h[0].url for h in hits],
            "posting_url,locked,status,origin", f"&user_id=eq.{self.uid}")}
        if not DRY:
            # Keine ausgeblendete/gelöschte Stelle wieder sichtbar machen. Frühere reguläre Treffer unangetastet lassen.
            hits = [h for h in hits if h[0].url in existing and existing[h[0].url]["status"] != "ausgeblendet"]
        mutable = [h for h in hits if DRY or (existing[h[0].url]["origin"] == "startscan"
                   and existing[h[0].url]["status"] in ("neu", "gesehen"))]
        saved = sum(existing.get(h[0].url, {}).get("status") == "gemerkt"
                    and existing[h[0].url]["origin"] == "startscan" and not existing[h[0].url]["locked"] for h in hits)
        chosen = {h[0].url for h in mutable[:max(0, FREE_JOBS - saved)]}
        for j, _sc, _n in hits:
            self.locked[j.url] = existing.get(j.url, {}).get("locked", False)
        for j, _sc, _n in mutable:
            self.locked[j.url] = LOCK_FREE and self.free and j.url not in chosen
        hits = sorted(hits, key=lambda h: self.locked[h[0].url])  # stabile Sortierung: sichtbare zuerst
        if hits and not DRY:
            # Erst sperren, dann freischalten; gespeicherte Nutzerentscheidungen bleiben auch bei einem laufenden Scan erhalten.
            for lock in (True, False):
                urls = [h[0].url for h in mutable if self.locked[h[0].url] == lock
                        and existing[h[0].url]["locked"] != lock]
                for chunk in in_chunks(urls):
                    self.d.patch("user_postings", f"user_id=eq.{self.uid}&origin=eq.startscan&status=in.(neu,gesehen)"
                                 f"&posting_url=in.{quote(in_list(chunk))}", {"locked": lock})
            t = now()
            self.d.upsert("user_postings", [{"user_id": self.uid, "posting_url": j.url,
                                             "found_at": (t - timedelta(milliseconds=i)).isoformat()}
                                            for i, (j, _sc, _n) in enumerate(hits)
                                            if existing[j.url]["origin"] == "startscan"
                                            and existing[j.url]["status"] in ("neu", "gesehen")], "user_id,posting_url")
        return hits


def lock_employers(d: DB, uid: str):
    """Ohne Abo: nur die ersten FREE_EMPLOYERS Firmen des Startscans (in der Reihenfolge, in der sie gefunden
    wurden: Wunschfirmen, Katalog, Jobbörse …) sichtbar, die übrigen gesperrt."""
    if DRY:
        return
    rows = d.get("user_employers", f"select=employer_id&user_id=eq.{uid}&origin=eq.scan&active=eq.true"
                                   f"&order=created_at.asc,employer_id.asc")
    ids = [r["employer_id"] for r in rows]
    for part, locked in ((ids[:FREE_EMPLOYERS], False), (ids[FREE_EMPLOYERS:], True)):
        for i in range(0, len(part), 150):
            d.patch("user_employers", f"user_id=eq.{uid}&employer_id=in.{quote(in_list(part[i:i + 150]))}",
                    {"locked": locked})


def is_fresh(j: Job) -> bool:
    """Neu = höchstens NEW_DAYS alt. Ohne Datum (viele Karriereseiten) zählt, dass wir sie gerade erst sehen."""
    return j.posted is None or (date.today() - j.posted).days <= NEW_DAYS


def company_key(name: str) -> str:
    """Firmenname ohne Rechtsform, Akzente und Leerzeichen: "M. Braun Inertgas-Systeme GmbH" -> "mbrauninertgassysteme"."""
    n = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode().lower()
    n = re.sub(r"\b(gmbh|ag|se|kg|kgaa|mbh|co|ug|ohg|e\.?v\.?|inc|ltd|haftungsbeschrankt|group|gruppe)\b\.?", " ", n)
    return re.sub(r"[^a-z0-9]+", "", n)


def same_company(a: str, b: str) -> bool:
    if a == b:
        return True
    short, long_ = sorted((a, b), key=len)
    return len(short) >= 5 and long_.startswith(short)


def title_key(title: str) -> str:
    """Titel ohne Ortszusatz am Ende ("…, München", "… in Bad Tölz"); höchstens zwei großgeschriebene Wörter,
    damit "… in Forschung und Entwicklung" nicht gekürzt wird."""
    t = re.sub(r"\s*(,|\bin)\s+[A-ZÄÖÜ][\wäöüß.-]+( [A-ZÄÖÜ][\wäöüß.-]+)?$", "", title or "")
    return norm_title(t) or norm_title(title)


def dedupe(hits):
    """Gleiche Stelle über mehrere Quellen (Arbeitsagentur und Karriereseite) nur einmal, auch wenn der
    Firmenname leicht anders geschrieben ist (INGÉROP / INGEROP, MBRAUN / M. Braun Inertgas-Systeme)."""
    groups: dict[str, list] = {}
    for h in hits:
        groups.setdefault(title_key(h[0].title), []).append(h)
    out = []
    for items in groups.values():
        kept: list[tuple[str, tuple]] = []
        for h in items:
            ck = company_key(h[0].company)
            for i, (k, prev) in enumerate(kept):
                if same_company(ck, k):
                    better = prev[0].source == "Arbeitsagentur" and h[0].source != "Arbeitsagentur"
                    if better or (h[1] > prev[1] and prev[0].source == h[0].source):
                        kept[i] = (ck, h)
                    break
            else:
                kept.append((ck, h))
        out += [h for _, h in kept]
    # Jobbörse und Karriereseite schreiben denselben Titel oft leicht anders ("Entwicklungsingenieur (m/w/d)
    # Luft- und Raumfahrt" / "Entwicklungsingenieur Luft- & Raumfahrt"): dann zählt die Anzeige der Firma.
    own = [(company_key(h[0].company), set(title_key(h[0].title).split())) for h in out if h[0].source != "Arbeitsagentur"]

    def twin(h) -> bool:
        ck, words = company_key(h[0].company), set(title_key(h[0].title).split())
        return any(same_company(ck, k) and words and len(words & w) / len(words | w) >= 0.6 for k, w in own)

    return [h for h in out if h[0].source != "Arbeitsagentur" or not twin(h)]


def _same_place(a: str | None, b: str | None) -> bool:
    """Können zwei Ortsangaben denselben Arbeitsort meinen? Fehlt einer oder ist er grob ("Deutschland"): ja."""
    if needs_place(a) or needs_place(b):
        return True
    ka, kb = set(place_keys(a)), set(place_keys(b))
    return bool(ka & kb) or any(x in y or y in x for x in ka for y in kb)


def is_twin(a: Job, b: Job) -> bool:
    """Dieselbe Stelle zweimal? Gleiche Firma, (fast) gleicher Titel, kein anderer Ort: aus Jobbörse und
    Karriereseite, oder von der Firma mit neuer Nummer erneut eingestellt."""
    if not same_company(company_key(a.company), company_key(b.company)):
        return False
    ta, tb = title_key(a.title), title_key(b.title)
    if ta != tb:
        wa, wb = set(ta.split()), set(tb.split())
        if not (wa and wb) or len(wa & wb) / len(wa | wb) < (0.6 if "Arbeitsagentur" in (a.source, b.source) else 0.9):
            return False
    return _same_place(a.location, b.location)


def known_twins(d: DB, uid: str, hits: list, quiet: list):
    """Neue Treffer, die schon als Treffer der Person dastehen (andere Quelle oder neu eingestellt), nicht doppelt
    eintragen. Ist der neue besser (Anzeige der Firma statt Jobbörse) oder der alte nicht mehr online, ersetzt er den
    alten: mit dessen Status und ohne neue Meldung. Gemerkte bleiben, wie sie sind. Gibt (hits, quiet, ersetzen)
    zurück; ersetzen: [(alte URL, Status des alten)] für die stillen neuen, in derselben Reihenfolge wie quiet."""
    if DRY or not (hits or quiet):
        return hits, quiet, []
    mine = d.get("user_postings", f"select=posting_url,status&user_id=eq.{uid}")
    status = {r["posting_url"]: r["status"] for r in mine}
    old = [Job(r["company"] or "", r["title"] or "", r["url"], r.get("location") or "", source=r.get("source") or "")
           for r in get_in(d, "postings", "url", status.keys(), "url,company,title,location,source,gone_at")
           if not r.get("gone_at")] if status else []
    by_co: dict[str, list] = {}
    for j in old:
        by_co.setdefault(company_key(j.company)[:5], []).append(j)
    keep_hits, keep_quiet, moved, dropped = [], [], [], 0
    for group, out in ((hits, keep_hits), (quiet, keep_quiet)):
        for h in group:
            j = h[0]
            twin = next((o for o in by_co.get(company_key(j.company)[:5], []) if o.url != j.url and is_twin(o, j)), None)
            if not twin:
                out.append(h)
                continue
            st = status.get(twin.url)
            if st in ("neu", "gesehen") and twin.source == "Arbeitsagentur" and j.source != "Arbeitsagentur":
                moved.append((h, twin.url, st))  # Anzeige der Firma statt Jobbörse: ersetzen, still
            else:
                dropped += 1
    if moved or dropped:
        print(f"  {dropped} Treffer standen schon da, {len(moved)} ersetzen ihre Fassung aus der Jobbörse")
    return keep_hits, keep_quiet, moved


def auth_email(d: DB, uid: str) -> str | None:
    base = d.base.replace("/rest/v1", "")
    r = _send("GET", f"{base}/auth/v1/admin/users/{uid}", headers=d.h, timeout=30)
    return r.json().get("email") if r.ok else None


# ---------------------------------------------------------------- Regelmäßiger Lauf

def active_subs(d: DB) -> dict[str, dict]:
    """Nutzer mit laufendem Abo oder Freizugang: user_id -> Abo."""
    return {s["user_id"]: s for s in d.get("subscriptions", "select=user_id,status,frequency,comp")
            if s.get("comp") or s["status"] in ACTIVE}


def due_users(d: DB):
    """Fällige Profile: mit Abo (oder Freizugang) im Rhythmus des Abos, alle anderen kostenlos freitags. Der Rhythmus
    steht danach in profile["frequency"]. Fällt ein Termin ohne Abo nicht auf einen Freitag (z. B. nach dem Ende
    eines Abos), wird er still auf den nächsten Freitag verschoben. Ohne Abo und mit abbestellten Mails ist niemand
    fällig; mit Abo läuft die Suche weiter (das Dashboard füllt sich), nur ohne Mail."""
    paid = active_subs(d)
    horizon = (now() + timedelta(minutes=20)).isoformat()  # der Lauf startet um 18 Uhr, Termine liegen auf 18 Uhr
    rows = d.get("search_profiles", f"select=*&next_scan_at=lte.{quote(horizon)}")
    out = []
    local_day = (now() + _berlin_offset(now())).weekday()
    for p in rows:
        s = paid.get(p["user_id"])
        p["_paid"] = bool(s)
        if s:
            p["frequency"] = s.get("frequency") or p.get("frequency")
        elif p.get("mail_off"):
            continue  # ohne Abo und Mails abbestellt: Suchen hätte keinen Nutzen, kostet aber KI
        else:
            p["frequency"] = FREE_FREQUENCY
            if local_day not in SCAN_DAYS[FREE_FREQUENCY]:
                if not DRY:
                    d.patch("search_profiles", f"user_id=eq.{p['user_id']}",
                            {"next_scan_at": next_scan_at(FREE_FREQUENCY).isoformat()})
                continue
        out.append(p)
    return out


def link_url(link: dict, e: dict) -> str | None:
    """Welche Seite für diese Firma gelesen wird: eigene Karriereseite, sonst (fehlt oder nicht lesbar) die Suche
    der Arbeitsagentur nach dem Firmennamen."""
    status = link.get("careers_status")
    if status == "ok" and link.get("careers_url"):
        return link["careers_url"]
    if status != "error" and is_real_careers(e.get("careers_url")):
        return e["careers_url"]
    return aa_search_url(e["name"], e.get("city"))


REPAIR_MAX = int(os.environ.get("SCAN_REPAIR_MAX", 10))   # Firmen ohne Karriereseite, die die KI je Tag sucht (kostet)
REPAIR_TRIES = 3    # nach so vielen vergeblichen KI-Suchen ist Schluss, bis die Seite wieder fehlerfrei gelesen wird
REPAIR_DAYS = 14    # dieselbe Firma frühestens nach so vielen Tagen erneut
SITE_CHECK_MAX = 40  # Firmen je Tag, deren Karriereseite ohne KI über ihre Webseite gesucht wird (kostenlos)
HARD_FAIL = re.compile(r"HTTP 404|HTTP 410|ERR_NAME_NOT_RESOLVED|ERR_CERT|nicht erreichbar", re.I)


def settle_stuck(d: DB, links: list, employers: dict):
    """Den Stand der Firmenliste angleichen: Firmen, die seit einem abgebrochenen Startscan auf
    "queued/searching/checking" stehen, und Firmen ohne Karriereseite, für die es inzwischen eine gibt.
    Karriereseite bekannt -> ok, sonst missing (dann sucht repair_missing sie neu)."""
    old = (now() - timedelta(hours=6)).isoformat()
    for l in links:
        e = employers.get(l["employer_id"])
        if not e:
            continue
        if is_real_careers(e.get("careers_url")) and (
                l.get("careers_status") == "missing"
                or (l.get("careers_status") == "error" and e.get("crawler_status") == "ok")):
            # Karriereseite inzwischen bekannt (nachgetragen, repariert, von einem anderen Nutzer gefunden) oder der
            # zentrale Abruf liest sie fehlerfrei
            values = {"careers_status": "ok", "careers_url": e["careers_url"], "careers_note": None}
            l.update(values)
            if not DRY:
                d.patch("user_employers", f"user_id=eq.{l['user_id']}&employer_id=eq.{l['employer_id']}", values)
            continue
        if l.get("careers_status") not in ("queued", "searching", "checking") or l["created_at"] > old:
            continue
        url = l.get("careers_url") if is_real_careers(l.get("careers_url")) else e.get("careers_url")
        values = ({"careers_status": "ok", "careers_url": url, "careers_note": None} if is_real_careers(url)
                  else {"careers_status": "missing", "careers_note": "Keine Karriereseite gefunden"})
        l.update(values)
        if not DRY:
            d.patch("user_employers", f"user_id=eq.{l['user_id']}&employer_id=eq.{l['employer_id']}", values)


def repair_missing(d: DB, links: list, employers: dict):
    """Firmen, deren Karriereseite fehlt oder nicht erreichbar ist (umgezogen, Domain weg, falsch geraten), werden
    erneut gesucht: erst kostenlos über die Webseite (SITE_CHECK_MAX je Tag), was dann noch fehlt per KI-Websuche
    (REPAIR_MAX je Tag, je Firma höchstens REPAIR_TRIES-mal). Gefundene Seiten gelten sofort für alle Nutzer dieser
    Firma. Läuft im zentralen Abruf vor dem Lesen, gefundene Seiten werden also noch am selben Tag gelesen."""
    cutoff = now() - timedelta(days=REPAIR_DAYS)
    broken, own, users = {}, set(), {}
    for l in links:
        e = employers.get(l["employer_id"])
        if not e:
            continue
        st = e.get("crawler_status") or ""
        if st.startswith("Einbruch"):
            continue  # einmal gestört: erst der nächste Lauf entscheidet (save_pages), nicht gleich neu suchen
        if (l.get("careers_status") in ("missing", "error") or not is_real_careers(e.get("careers_url"))
                or st == "0 Stellen erkannt" or HARD_FAIL.search(st)):
            broken[e["id"]] = e
            users[e["id"]] = users.get(e["id"], 0) + 1
            if l.get("origin") == "manual":
                own.add(e["id"])

    def due(field: str) -> list:
        """Noch nie oder vor mehr als REPAIR_DAYS gesucht. Zuerst selbst eingetragene Firmen, dann noch nie gesuchte,
        dann Firmen, die bei mehreren Nutzern auf der Liste stehen."""
        rows = [e for e in broken.values() if not (_ts(e.get(field)) and _ts(e[field]) > cutoff)]
        return sorted(rows, key=lambda e: (e["id"] not in own, e.get(field) is not None, -users[e["id"]]))

    def save(e: dict, hit: dict | None, values: dict):
        """Ergebnis einer Suche festhalten; ein Fund gilt für alle Nutzer der Firma."""
        if hit:
            values = {**values, "careers_url": hit["careers_url"], "crawler_status": None}
            if hit.get("website") and not e.get("website"):
                values["website"] = hit["website"]
        e.update(values)
        if DRY:
            return
        d.patch("employers", f"id=eq.{e['id']}", values)
        if hit:
            d.patch("user_employers", f"employer_id=eq.{e['id']}", {
                "careers_url": hit["careers_url"], "careers_status": "ok", "careers_note": None,
                "updated_at": now().isoformat()})

    def plain(e):
        try:
            res = resolve_careers({"name": e["name"], "website": e.get("website"), "logo_url": e.get("logo_url")})
            if res["careers_url"] and res["ok"]:
                return e, {"careers_url": res["careers_url"], "website": res["website"]}
        except Exception:  # noqa: BLE001
            pass
        return e, None

    names = []
    sites = due("careers_site_checked_at")[:SITE_CHECK_MAX]
    if sites:
        with ThreadPoolExecutor(max_workers=6) as ex:
            for e, hit in ex.map(plain, sites):
                save(e, hit, {"careers_site_checked_at": now().isoformat()})
                if hit:
                    broken.pop(e["id"], None)
                    names.append(e["name"])
        print(f"Karriereseiten ohne KI gesucht: {len(names)} von {len(sites)} gefunden")

    # KI nur für Firmen, bei denen die kostenlose Suche schon erfolglos war
    todo = [e for e in due("careers_repair_at")
            if e.get("careers_site_checked_at") and (e.get("careers_repair_tries") or 0) < REPAIR_TRIES][:REPAIR_MAX]
    asked = by_ai = 0
    for i in range(0, len(todo) if ai.enabled() else 0, 4):  # kleine Gruppen: in großen sucht die KI zu oberflächlich
        batch = todo[i:i + 4]
        try:
            pages = ai.find_career_pages([{"key": e["id"], "name": e["name"], "city": e.get("city"),
                                           "website": e.get("website")} for e in batch], batch[0].get("city") or "Deutschland")
        except Exception as ex:  # noqa: BLE001
            print(f"  KI-Suche fehlgeschlagen: {type(ex).__name__}")
            continue  # KI nicht erreichbar (z. B. Guthaben leer): zählt nicht als Versuch, morgen wieder
        for e in batch:
            hit = pages.get(e["id"]) or {}
            url = D.board_root(hit.get("careers_url"))
            ok = bool(url and not D.not_careers(url) and D.check_careers(url)[0])
            save(e, {"careers_url": url, "website": hit.get("website")} if ok else None,
                 {"careers_repair_at": now().isoformat(), "careers_repair_tries": (e.get("careers_repair_tries") or 0) + 1})
            asked += 1
            if ok:
                by_ai += 1
                names.append(e["name"])
    if todo:
        print(f"Karriereseiten mit KI gesucht: {by_ai} von {asked} gefunden ({len(todo)} Firmen an der Reihe)")
    if names:
        print("  Gefunden: " + ", ".join(names[:12]))


def central_search(d: DB):
    """Alles, was die KI im Internet nach Firmen und Karriereseiten sucht, einmal am Tag für alle Nutzer, vor dem Lesen
    der Seiten: je Profil einmal pro Woche neue Firmen im Umkreis, danach fehlende Karriereseiten. Der Abendlauf sucht
    nichts mehr, er liest nur die Datenbank."""
    paid = active_subs(d)
    profiles = [p for p in d.get("search_profiles", "select=*&last_scan_at=not.is.null")
                if p["user_id"] in paid or not p.get("mail_off")]
    if not profiles:
        return
    cutoff = now() - timedelta(days=WEEKLY_DAYS, hours=-6)  # Spielraum: der Abruf startet nicht auf die Minute genau
    due = [p for p in profiles if not (_ts(p.get("research_at")) and _ts(p["research_at"]) > cutoff)]
    if ai.enabled() and WEEKLY_SEARCHES > 0 and not DRY and due:
        new = 0
        for p in due:
            try:
                new += weekly_research(d, p)
                d.patch("search_profiles", f"user_id=eq.{p['user_id']}", {"research_at": now().isoformat()})
            except Exception as ex:  # noqa: BLE001
                print(f"  KI-Suche nach Firmen übersprungen: {type(ex).__name__}")  # ohne Zeitstempel: morgen wieder
        print(f"Wöchentliche KI-Suche nach Firmen: {len(due)} Profile, {new} neue Firmen")
    links = get_in(d, "user_employers", "user_id", [p["user_id"] for p in profiles],
                   "user_id,employer_id,created_at,active,origin,careers_url,careers_status", "&active=eq.true")
    employers = {e["id"]: e for e in get_in(d, "employers", "id", {l["employer_id"] for l in links},
                                            "id,name,careers_url,website,logo_url,city,crawler_status,careers_repair_at,"
                                            "careers_repair_tries,careers_site_checked_at")}
    settle_stuck(d, links, employers)
    repair_missing(d, links, employers)


FULL_READ_WEEKDAY = 4  # freitags lesen wir alle Listen ganz (an dem Tag laufen alle Abos)


def known_for_early_stop(d: DB, employers: dict):
    """Bekannte Stellen der Firmen an die Leser geben, damit nach Datum sortierte Listen (SuccessFactors, Workday)
    aufhören dürfen, sobald nur noch Bekanntes kommt. Nur für Firmen, die schon einmal sauber gelesen wurden.
    Freitags (und mit SCAN_FULL_READ=1) wird alles gelesen, als Sicherheitsnetz, falls eine Liste doch anders
    sortiert ist; dann bleibt KNOWN leer."""
    sources.KNOWN.clear()
    if date.today().weekday() == FULL_READ_WEEKDAY or os.environ.get("SCAN_FULL_READ") == "1":
        print("Heute werden alle Listen ganz gelesen")
        return
    eids = [eid for eid, e in employers.items() if e.get("baseline_at") and (e.get("crawler_status") or "ok") == "ok"]
    sources.KNOWN.update(r["url"] for r in get_in(d, "postings", "employer_id", eids, "url"))
    print(f"Bekannte Stellen für den frühen Abbruch: {len(sources.KNOWN)}")


SLUMP_MIN = 20      # ab so vielen Stellen bei der letzten Lesung wird ein Einbruch geprüft
SLUMP_SHARE = 0.4   # weniger als dieser Anteil der letzten Lesung gilt als Einbruch
JUMP_MIN = 5        # Sprung: so viele Stellen einer Firma auf einmal erstmals gesehen ...
JUMP_SHARE = 0.3    # ... und mehr als dieser Anteil ihrer Stellen: Leser liest mehr, keine Einstellungswelle


def slump(e: dict, n: int) -> bool:
    """Liefert eine Seite plötzlich viel weniger Stellen als bei der letzten Lesung derselben Adresse? Beim zweiten
    Mal hintereinander nicht mehr: dann hat die Firma wirklich weniger Stellen (oder die Seite ist umgebaut)."""
    prev = e.get("crawler_count") or 0
    return (prev >= SLUMP_MIN and n < prev * SLUMP_SHARE and e.get("crawler_checked_at") is not None
            and not (e.get("crawler_status") or "").startswith("Einbruch"))


def save_pages(d: DB, pages: dict, url_to_eid: dict, employers: dict, early: set):
    """Gelesene Stellen speichern und je Firma den Lesestand festhalten. Früh beendete Listen (nur der neueste Teil
    gelesen) bekommen keinen neuen Lesezeitpunkt: der Startscan nimmt Stellen nur aus ganz gelesenen Seiten."""
    rows, patches = [], []
    for url, (jobs, kind, errors) in pages.items():
        eids = url_to_eid.get(url)
        eids = eids if isinstance(eids, list) else [eids]
        eid = eids[0]  # doppelte Firmenzeilen mit derselben Karriereseite: Stellen hängen an der ersten
        for j in jobs:
            if j.title and j.url:
                rows.append(posting_row(j, eid))
        e = employers.get(eid)
        if DRY or not e or url != e.get("careers_url"):
            continue
        problem = "; ".join(x for x in errors if not x.startswith("INFO"))
        if not jobs and not errors:
            problem = "0 Stellen erkannt"
        values = {"crawler_kind": kind, "crawler_count": len(jobs), "crawler_status": problem or "ok",
                  "crawler_checked_at": now().isoformat()}
        if slump(e, len(jobs)) and url not in early:
            # Einbruch (Zeitlimit, Seite kurz gestört, Leser verschluckt sich): die letzte gute Lesung bleibt gültig,
            # sonst verschwinden ihre Stellen sofort aus allen Ergebnissen. Bleibt es beim nächsten Lauf so, gilt es.
            print(f"  Einbruch bei {e.get('name')}: {len(jobs)} statt {e.get('crawler_count')} Stellen, "
                  f"letzte Lesung bleibt gültig {('(' + problem[:80] + ')') if problem else ''}")
            values = {"crawler_status": f"Einbruch: {len(jobs)} statt {e.get('crawler_count')} Stellen"
                                        + (f" ({problem[:150]})" if problem else "")}
        if url in early:
            del values["crawler_count"]  # nur der neueste Teil gelesen: die Gesamtzahl bleibt vom letzten vollen Lauf
            del values["crawler_checked_at"]
        if not problem and not e.get("baseline_at"):
            values["baseline_at"] = now().isoformat()
        if not problem and e.get("careers_repair_tries"):
            values["careers_repair_tries"] = 0  # Seite wird wieder gelesen: Suchversuche zählen von vorn
        patches += [(x, values) for x in eids if x]  # alle Zeilen der Seite gelten als gelesen
    with ThreadPoolExecutor(max_workers=8) as ex:  # viele Firmen je Lauf: Anfragen parallel
        list(ex.map(lambda p: d.patch("employers", f"id=eq.{p[0]}", p[1]), patches))
    # erst die Stellen, dann ist last_seen nie älter als der Lesezeitpunkt minus Lesedauer
    store_postings(d, rows)
    for url, (jobs, _kind, errors) in pages.items():
        portal = portal_of(errors)
        if portal and jobs:
            move_careers_url(d, url, portal)


def central_crawl(d: DB, limit: int | None = None):
    """Zentraler Abruf: liest die Karriereseiten aller Firmen im Katalog, einmal für alle Nutzer, unabhängig davon,
    wer sie gerade braucht. Danach kommt der Startscan in bekannten Regionen fast ohne eigenes Lesen aus.
    Seiten, die in den letzten CRAWL_MIN_HOURS Stunden gelesen wurden, bleiben liegen (Wiederanlauf nach Abbruch).
    Listen werden ganz gelesen (kein früher Abbruch), damit der Seitenspeicher vollständig ist."""
    t0 = time.time()
    used0 = dict(ai.USAGE)
    if not limit:  # Testlauf mit wenigen Seiten: ohne Suche
        try:
            central_search(d)
        except Exception as ex:  # noqa: BLE001
            print(f"Suche nach Firmen und Karriereseiten übersprungen: {type(ex).__name__}")
    rows = d.get("employers", "select=id,name,careers_url,website,logo_url,city,baseline_at,crawler_count,size,source,"
                              "crawler_status,crawler_checked_at,careers_repair_at,careers_repair_tries"
                              "&careers_url=not.is.null")
    cutoff = now() - timedelta(hours=CRAWL_MIN_HOURS)
    due = [e for e in rows if is_real_careers(e.get("careers_url")) and not D.not_careers(e["careers_url"])
           and not ((_ts(e.get("crawler_checked_at")) or cutoff) > cutoff)]
    # zuerst, was am längsten nicht gelesen wurde; Seiten, die zuletzt Fehler hatten, zum Schluss
    due.sort(key=lambda e: ((e.get("crawler_status") or "ok") != "ok", _ts(e.get("crawler_checked_at")) or datetime.min.replace(tzinfo=timezone.utc)))
    if limit:
        due = due[:limit]
    print(f"Zentraler Abruf: {len(due)} von {len(rows)} Karriereseiten fällig")
    if not due:
        return
    sources.KNOWN.clear()
    pages = read_pages([(e["careers_url"], e["name"]) for e in due], use_browser=has_browser(), http_workers=12)
    places = german_places(d, budget=1500)
    place_pages(places, pages)
    save_places(d, places)
    employers = {e["id"]: e for e in due}
    url_to_eids: dict[str, list] = {}
    for e in due:  # dieselbe Karriereseite bei mehreren Firmenzeilen: einmal lesen, für alle festhalten
        url_to_eids.setdefault(e["careers_url"], []).append(e["id"])
    save_pages(d, pages, url_to_eids, employers, set())
    try:
        detail_places(d, places)
        save_places(d, places)
    except Exception as ex:  # noqa: BLE001
        print(f"Orte aus Anzeigen nicht nachgelesen: {type(ex).__name__}")
    try:
        mark_gone(d)
    except Exception as ex:  # noqa: BLE001
        print(f"Abgelaufene Anzeigen nicht geprüft: {type(ex).__name__}")
    try:
        repair_thin(d, due, pages)
    except Exception as ex:  # noqa: BLE001
        print(f"Stellenlisten großer Firmen nicht nachgesucht: {type(ex).__name__}")
    try:  # Stellen, die seit 45 Tagen nicht mehr da sind und bei niemandem als Treffer stehen
        print(f"Alte Stellen gelöscht: {d.rpc('prune_postings', {'p_days': 45})}")
    except Exception as ex:  # noqa: BLE001
        print(f"Alte Stellen nicht gelöscht: {type(ex).__name__}")
    ok = sum(1 for _j, _k, errs in pages.values() if not [x for x in errs if not x.startswith("INFO")])
    print(f"Zentraler Abruf fertig: {ok} von {len(due)} Seiten fehlerfrei, "
          f"{sum(len(j) for j, _k, _e in pages.values())} Stellen ({time.time() - t0:.0f}s); {ai_cost(used0)}")


THIN_JOBS = 20       # weniger Stellen bei einem Konzern oder Top-Arbeitgeber: vermutlich nur eine Übersichtsseite
THIN_REPAIR_MAX = 12  # so viele solche Firmen sucht der zentrale Abruf je Lauf neu (KI-Websuche, in Vierergruppen)


def repair_thin(d: DB, due: list, pages: dict):
    """Konzerne und Top-Arbeitgeber, bei denen wir auffällig wenige Stellen lesen, stehen meist mit einer
    Übersichtsseite ("Karriere bei uns") im Katalog statt mit der Stellenliste. Die KI sucht die Stellenliste
    (Suchwörter wie "Stellenangebote", "Jobs", "Jobportal"); übernommen wird ein Fund nur, wenn wir dort deutlich
    mehr Stellen lesen. Jede Firma frühestens nach REPAIR_DAYS erneut."""
    if not ai.enabled() or DRY:
        return
    cutoff = now() - timedelta(days=REPAIR_DAYS)
    seen, todo = set(), []
    for e in due:
        url = e["careers_url"]
        if url in seen or url not in pages or (e.get("size") != "konzern" and e.get("source") != "top"):
            continue
        tried = _ts(e.get("careers_repair_at"))
        if (e.get("crawler_count") or 0) >= THIN_JOBS:
            continue  # bisher gut gelesen: ein Einbruch heute ist kein Grund für einen neuen Link (siehe slump)
        if len(pages[url][0]) < THIN_JOBS and not (tried and tried > cutoff):
            seen.add(url)
            todo.append(e)
    todo = todo[:THIN_REPAIR_MAX]
    if not todo:
        return
    print(f"Stellenlisten großer Firmen nachsuchen: {len(todo)}")
    found: dict[str, str] = {}
    asked = []
    for i in range(0, len(todo), 4):
        batch = todo[i:i + 4]
        try:
            res = ai.find_career_pages([{"key": e["id"], "name": e["name"], "city": e.get("city"),
                                         "website": e.get("website"), "known": e["careers_url"]} for e in batch],
                                       "Deutschland")
        except Exception as ex:  # noqa: BLE001
            print(f"  KI-Suche fehlgeschlagen: {type(ex).__name__}")
            continue
        asked += batch
        for e in batch:
            url = (res.get(e["id"]) or {}).get("careers_url")
            if url and url.split("#")[0].rstrip("/") != e["careers_url"].split("#")[0].rstrip("/") \
                    and not D.not_careers(url):
                found[e["id"]] = url

    def check(e):
        old = len(pages[e["careers_url"]][0])
        try:
            jobs, _kind, _errs = fetch_company_isolated(e["name"], found[e["id"]], timeout=300)
        except Exception:  # noqa: BLE001
            return e, old, 0
        return e, old, len(jobs)

    stamp = now().isoformat()
    better = 0
    with ThreadPoolExecutor(max_workers=3) as ex:
        for e, old, new in ex.map(check, [e for e in todo if e["id"] in found]):
            if new >= max(2 * old, old + 10):
                print(f"  {e['name']}: {old} -> {new} Stellen, neue Liste {found[e['id']]}")
                move_careers_url(d, e["careers_url"], found[e["id"]])
                d.patch("employers", f"careers_url=eq.{quote(found[e['id']], safe='')}", {"crawler_checked_at": None})
                better += 1
            else:
                print(f"  {e['name']}: Fund {found[e['id']]} bringt {new} statt {old} Stellen, alter Link bleibt")
    for e in asked:  # mit und ohne Fund: erst nach REPAIR_DAYS wieder suchen
        d.patch("employers", f"id=eq.{e['id']}", {"careers_repair_at": stamp})
    print(f"  {better} von {len(todo)} Firmen mit besserer Stellenliste")


DETAIL_MAX = int(os.environ.get("SCAN_DETAIL_MAX", 4000))         # Anzeigen je Lauf, deren Ort nachgelesen wird
DETAIL_SECONDS = int(os.environ.get("SCAN_DETAIL_SECONDS", 1500))  # Zeitbudget dafür
DETAIL_PER_HOST = 400   # je Seite und Lauf höchstens so viele Anzeigen (der Rest an den nächsten Tagen)
DETAIL_SKIP = re.compile(r"\.pdf($|\?)|linkedin\.com|xing\.com|arbeitsagentur\.de|mailto:", re.I)
GERMAN_HINT = re.compile(r"germany|deutschland|\bde\b|\bdeu\b|bundesweit|deutschlandweit", re.I)


def needs_place(location: str | None) -> bool:
    """Nennt die Ortsangabe keinen bestimmten Ort in Deutschland, obwohl die Stelle wohl in Deutschland liegt? Leer,
    nur "Deutschland", "hybrid", "Remote", ein Bundesland, "Elbit Systems Deutschland GmbH" … Dann wird der Ort aus
    der Anzeige gelesen. Orte im Ausland ("Seattle, WA") und bekannte deutsche Orte brauchen das nicht."""
    low = MANY_PLACES.sub(" ", (location or "").lower())
    keys = [k for k in place_keys(low) if len(k) >= 3]
    if any(orte.candidates(k) for k in keys):
        return False
    return not keys or all(k in orte.REGIONS for k in keys) or bool(GERMAN_HINT.search(low))


def ad_place_row(r: dict, found: str | None, stamp: str, coords=None) -> dict:
    """Zeile für postings aus dem Ort, den die Anzeige nennt (sources.ad_place). Ein Ort in Deutschland ersetzt die
    grobe Angabe der Liste und bekommt Koordinaten; ein Ort im Ausland ersetzt sie ohne Koordinaten (die Stelle gilt
    dann als fern). Nennt die Anzeige nichts, bleibt der Text, und Koordinaten vom Firmensitz fallen weg: Sie sagen
    nichts über den Arbeitsort (Fraunhofer Münster stand sonst in München)."""
    row = {"url": r["url"], "company": r["company"], "title": r["title"], "detail_checked_at": stamp}
    if found is None:  # Seite nicht lesbar: beim nächsten Lauf erneut
        row.pop("detail_checked_at")
        return row
    found = re.sub(r"\s+", " ", found).strip()[:300]
    german = [k for k in place_keys(found) if len(k) >= 3 and orte.candidates(k)]
    if german:
        pos = None
        for k in german:
            pos = (coords or (lambda x: orte.lookup(x, sure=True)))(k)
            if pos:
                break
        row |= {"location": found, "lat": pos[0] if pos else None, "lon": pos[1] if pos else None}
    elif found and not needs_place(found) and re.search(r"[^\W\d_]{3}", found):
        row |= {"location": found, "lat": None, "lon": None}
    elif r.get("hq"):
        row |= {"lat": None, "lon": None}
    return row


def upsert_mixed(d: DB, table: str, rows: list[dict], on: str):
    """Zeilen mit verschiedenen Feldern speichern: je Feldsatz ein Paket (PostgREST will in einem Paket gleiche)."""
    groups: dict[tuple, list] = {}
    for r in rows:
        groups.setdefault(tuple(sorted(r)), []).append(r)
    for part in groups.values():
        d.upsert(table, part, on)


def read_ad_places(rows: list[dict], seconds: float, per_host: int = DETAIL_PER_HOST, workers: int = 8):
    """Ort aus jeder Anzeige lesen (sources.ad_place), je Seite nacheinander mit Pause, mehrere Seiten zugleich.
    Gibt [(Zeile, Fund)] zurück; Fund None: nicht gelesen (Zeit um, Seite gestört)."""
    by_host: dict[str, list] = {}
    for r in rows:
        if r["url"].startswith("http") and not DETAIL_SKIP.search(r["url"]):
            by_host.setdefault(urlparse(r["url"]).netloc, []).append(r)
    until = time.monotonic() + seconds

    def host_rows(items):
        done = []
        for r in items[:per_host]:
            if time.monotonic() > until:
                break
            try:
                found = sources.ad_place(r["url"])
            except Exception:  # noqa: BLE001
                found = None
            done.append((r, found))
            time.sleep(0.5)
        return done

    out = []
    with ThreadPoolExecutor(max_workers=workers) as ex:
        for part in ex.map(host_rows, list(by_host.values())):
            out += part
    return out


def detail_places(d: DB, places=None, since_days: int | None = 3, seconds: int = DETAIL_SECONDS,
                  most: int | None = DETAIL_MAX, workers: int = 8, per_host: int = DETAIL_PER_HOST):
    """Ort aus der Anzeige nachlesen, wenn die Stellenliste keinen bestimmten nennt (leer, "Deutschland", "hybrid",
    Bundesland): einmal je Anzeige (detail_checked_at), ohne KI. Stellen mit bestimmtem Ort oder im Ausland werden
    nur als geprüft vermerkt. since_days None: alle gespeicherten Stellen (Nachholen)."""
    flt = ("select=url,company,title,location,lat,lon,employer_id,source&detail_checked_at=is.null"
           "&or=(lat.is.null,location.is.null,location.eq.,location.ilike.*germany*,location.ilike.*deutschland*,"
           "location.ilike.*remote*,location.ilike.*hybrid*,location.ilike.*standort*)")
    if since_days is not None:
        flt += f"&last_seen=gte.{quote((now() - timedelta(days=since_days)).isoformat(), safe='')}"
    rows = [r for r in d.get("postings", flt + "&order=last_seen.desc", most=most)
            if r.get("source") != "Arbeitsagentur"]
    if not rows:
        return
    stamp = now().isoformat()
    todo = [r for r in rows if needs_place(r.get("location"))]
    skip = [{"url": r["url"], "company": r["company"], "title": r["title"], "detail_checked_at": stamp}
            for r in rows if not needs_place(r.get("location"))]
    if skip and not DRY:
        d.upsert("postings", skip, "url")
    firms = {e["id"]: e for e in get_in(d, "employers", "id", {r["employer_id"] for r in todo if r.get("employer_id")},
                                         "id,lat,lon")}
    for r in todo:  # Koordinaten sind die des Firmensitzes (locate), nicht vom Arbeitsort
        e = firms.get(r.get("employer_id")) or {}
        r["hq"] = r.get("lat") is not None and (r.get("lat"), r.get("lon")) == (e.get("lat"), e.get("lon"))
    print(f"Orte aus Anzeigen nachlesen: {len(todo)} Anzeigen ohne bestimmten Ort, {len(skip)} mit Ort vermerkt")
    coords = (lambda k: (places.where(k) or [None])[0]) if places is not None else None
    # Ort steht schon in der Adresse der Anzeige (SuccessFactors: Postleitzahl oder "Heidenheim,-BW-(DE)"): ohne Abruf
    in_url = {}
    for r in todo:
        u = job_location(Job("", "", r["url"], r.get("location") or ""))
        if u != (r.get("location") or "").strip() and not needs_place(u):
            in_url[r["url"]] = u
    results = [(r, in_url[r["url"]]) for r in todo if r["url"] in in_url]
    results += read_ad_places([r for r in todo if r["url"] not in in_url], seconds, per_host=per_host, workers=workers)
    out = [ad_place_row(r, f, stamp, coords) for r, f in results]
    out = [x for x in out if "detail_checked_at" in x]
    if out and not DRY:
        upsert_mixed(d, "postings", out, "url")
    de = sum(1 for x in out if x.get("lat") is not None)
    named = sum(1 for x in out if x.get("location"))
    print(f"  {len(out)} Anzeigen gelesen: {named} mit Ort ({de} in Deutschland mit Koordinaten), "
          f"{len(out) - named} ohne Ortsangabe, {len(todo) - len(out)} offen")


GONE_AFTER_HOURS = 36   # so lange nicht mehr in der Liste gesehen, dann wird die Anzeige selbst geprüft


def mark_gone(d: DB, seconds: float = 900) -> int:
    """Treffer, die Nutzern angezeigt werden und seit GONE_AFTER_HOURS in keiner Liste mehr standen, an der Anzeige
    selbst prüfen (sources.ad_alive): Ist sie sicher weg, bekommt die Stelle gone_at und verschwindet aus dem Dashboard
    (gemerkte bleiben mit Hinweis). Nur "nicht gesehen" reicht nicht: Leser lesen manche Listen nicht ganz."""
    shown = {r["posting_url"] for r in d.get("user_postings", "select=posting_url&status=neq.ausgeblendet")}
    cut = now() - timedelta(hours=GONE_AFTER_HOURS)
    rows = [r for r in get_in(d, "postings", "url", shown, "url,company,title,last_seen,gone_at")
            if not r.get("gone_at") and (_ts(r.get("last_seen")) or cut) < cut]
    if not rows:
        return 0
    by_host: dict[str, list] = {}
    for r in rows:
        by_host.setdefault(urlparse(r["url"]).netloc, []).append(r)
    until = time.monotonic() + seconds

    def host_rows(items):
        out = []
        for r in items:
            if time.monotonic() > until:
                break
            try:
                out.append((r, sources.ad_alive(r["url"])))
            except Exception:  # noqa: BLE001
                out.append((r, None))
            time.sleep(0.5)
        return out

    results = []
    with ThreadPoolExecutor(max_workers=8) as ex:
        for part in ex.map(host_rows, list(by_host.values())):
            results += part
    stamp = now().isoformat()
    gone = [{"url": r["url"], "company": r["company"], "title": r["title"], "gone_at": stamp}
            for r, alive in results if alive is False]
    if gone and not DRY:
        d.upsert("postings", gone, "url")
    print(f"Abgelaufene Anzeigen: {len(rows)} Treffer länger nicht gesehen, {len(results)} geprüft, "
          f"{len(gone)} nicht mehr online, {sum(1 for _r, a in results if a is None)} unklar")
    return len(gone)


def german_places(d: DB, budget: int):
    """Ortsauflösung für Stellen (siehe ats_catalog.Places) mit den bekannten deutschen Orten aus geo_places."""
    import ats_catalog as A
    # nur bekannte deutsche Orte übernehmen; "nicht gefunden" fragt der Lauf neu (alte Einträge stammen teils von
    # Störungen bei Nominatim, z. B. stand "bremen" als nicht gefunden im Speicher)
    cache = {g["name"]: (g["lat"], g["lon"]) for g in d.get("geo_places", "select=name,lat,lon&lat=not.is.null")
             if not g["name"].startswith("welt:")}
    # "In Deutschland nicht gefunden" (Seattle, Kyiv) 30 Tage lang glauben, statt die Ortssuche jeden Tag neu damit zu
    # füllen. Gemerkt wird das nur, wenn Nominatim fehlerfrei geantwortet hat (siehe Places, D.geo_lookup_ok).
    fresh_since = quote((now() - timedelta(days=30)).isoformat(), safe="")
    for g in d.get("geo_places", f"select=name&lat=is.null&checked_at=gte.{fresh_since}"):
        if not g["name"].startswith("welt:"):
            cache.setdefault(g["name"], None)
    import orte
    return A.Places(cache, place_keys, D.settlement_in_germany, budget=budget, offline=orte.lookup,
                    ok_fn=D.geo_lookup_ok)


def save_places(d: DB, places):
    if places.fresh and not DRY:
        d.upsert("geo_places", [g | {"checked_at": now().isoformat()} for g in places.fresh], "name")
    places.fresh.clear()


def place_pages(places, pages: dict):
    """Jeder gelesenen Stelle ihren Ort in Deutschland mitgeben (lat/lon). Neue Stellen werden damit gespeichert:
    die Suche im Speicher findet Firmen mit vielen Standorten dann je Stelle im richtigen Umkreis."""
    for jobs, _kind, _errors in pages.values():
        for j in jobs:
            card = j.extra.get("card") or []
            if card and j.location == card[0] and len(jobs) >= 3:
                continue  # Ort nur geraten (erste Zeile der Karte): entscheidet card_places für die ganze Liste
            if j.extra.get("lat") is None and j.source != "Arbeitsagentur":
                w = places.where(j.location)
                if w:
                    j.extra["lat"], j.extra["lon"] = w[0]
        card_places(places, jobs)


def card_places(places, jobs: list):
    """Stellenkarten ohne beschrifteten Ort ("Ground Control Software / R40238 / Schrobenhausen"): die Spalte
    nehmen, in der bei den meisten Karten einer Liste ein Ort steht, und für alle Karten dieser Liste übernehmen.
    Geprüft wird an wenigen Karten, damit Bereichsnamen das Budget für die Ortssuche nicht aufbrauchen."""
    open_ = [j for j in jobs if j.extra.get("lat") is None and j.extra.get("card")]
    if len(open_) < 3:
        return
    best, best_hits = None, 0
    for i in range(6):
        sample = [j for j in open_ if len(j.extra["card"]) > i][:4]
        if len(sample) < 3:
            break
        hits = sum(1 for j in sample if places.where(j.extra["card"][i]))
        if hits > best_hits and hits * 2 > len(sample):
            best, best_hits = i, hits
        if hits == len(sample):
            break
    if best is None:
        return
    for j in open_:
        card = j.extra["card"]
        w = places.where(card[best]) if len(card) > best else None
        if w:
            j.location = card[best]
            j.extra["lat"], j.extra["lon"] = w[0]
            continue
        budget, places.budget = places.budget, 0  # Karte mit Zusatzzeile (Spalte verrutscht): nur bekannte Orte
        try:
            for line in card:
                w = places.where(line)
                if w:
                    j.location = line
                    j.extra["lat"], j.extra["lon"] = w[0]
                    break
        finally:
            places.budget = budget


def ats_catalog_run(d: DB, limit: int | None = None, collect_new: bool = True, geo_budget: int = 4000):
    """Katalog deutschlandweit aufbauen: Stellenübersichten der Bewerbersysteme aus Common Crawl sammeln, lesen und
    Firmen mit Stellen in Deutschland anlegen (ohne KI, ohne Kosten). Siehe ats_catalog.py."""
    import ats_catalog as A
    t0 = time.time()
    if collect_new:
        def keep(part: dict):  # nach jedem Muster speichern, damit ein Abbruch nichts verliert
            d.insert_ignore("ats_candidates", [{"url": u, "kind": k} for u, k in part.items()], "url")

        found = A.collect(log=print, on_pattern=keep)
        print(f"Common Crawl: {len(found)} Stellenübersichten ({time.time() - t0:.0f}s)")
    known = {url_key(e["careers_url"]): e["id"] for e in d.get("employers", "select=id,careers_url&careers_url=not.is.null")}
    todo = d.get("ats_candidates", "select=url,kind&checked_at=is.null&order=found_at.asc")
    # zuerst die Systeme mit den meisten deutschen Firmen; Greenhouse, Ashby und Lever sind überwiegend ausländisch
    order = {"personio": 0, "recruitee": 1, "smartrecruiters": 2, "ashby": 3, "lever": 4, "greenhouse": 5}
    todo.sort(key=lambda c: order.get(c["kind"], 9))
    if limit:
        todo = todo[:limit]
    places = german_places(d, geo_budget)
    print(f"Zu prüfen: {len(todo)} Stellenübersichten, {len(places.cache)} Orte bekannt")
    added = jobs_total = 0
    for i in range(0, len(todo), 300):
        chunk = todo[i:i + 300]
        marks, fresh = [], []
        for c in chunk:
            if url_key(c["url"]) in known:
                marks.append({"url": c["url"], "kind": c["kind"], "checked_at": now().isoformat(),
                              "employer_id": known[url_key(c["url"])], "note": "schon im Katalog"})
            else:
                fresh.append(c)
        sources.KNOWN.clear()
        pages = read_pages([(c["url"], c["url"]) for c in fresh], use_browser=False, depth=2, http_workers=12)
        kept = []
        for c in fresh:
            jobs, kind, errors = pages.get(c["url"], ([], c["kind"], []))
            german = []
            for j in jobs:
                w = places.where(j.location)
                if w:  # Lage der Stelle gleich mitspeichern: Firmen mit vielen Standorten passen dann je Stelle
                    j.extra["lat"], j.extra["lon"] = w[0]
                if w or places.is_german(j.location):
                    german.append(j)
            mark = {"url": c["url"], "kind": c["kind"], "checked_at": now().isoformat(), "jobs": len(jobs),
                    "german": len(german)}
            keep = len(german) >= 3 or (german and len(german) * 2 >= len(jobs))
            if not keep:
                marks.append(mark | {"note": "keine Stellen in Deutschland" if jobs else
                                     ("; ".join(errors)[:200] or "keine Stellen")})
                continue
            main = A.main_place(places, [j.location for j in german])
            kept.append((c, jobs, kind, errors, mark, main))

        # gebündelt: Namen parallel holen, Firmen in einem Aufruf anlegen, Stellen in einem Aufruf speichern
        with ThreadPoolExecutor(max_workers=8) as ex:
            names = list(ex.map(lambda k: A.company_name(k[0]["url"], k[0]["kind"]), kept))
        found, entry = {}, {}
        for (c, jobs, kind, errors, mark, main), name in zip(kept, names):
            key = norm_name(name)
            if not key or key in found:  # zwei Übersichten mit gleichem Namen: die erste zählt
                marks.append(mark | {"note": "gleichnamige Firma im selben Lauf"})
                continue
            pos, city = (main[0], main[1].title()) if main else (None, None)
            found[key] = {"name": name, "city": city, "careers_url": c["url"], "source": "ats-katalog",
                          "lat": pos[0] if pos else None, "lon": pos[1] if pos else None}
            entry[key] = (c, jobs, kind, errors, mark, pos, city)
        emps = ensure_employers(d, found) if found else {}
        save, url_to_eid, by_id, patches = {}, {}, {}, []
        for key, (c, jobs, kind, errors, mark, pos, city) in entry.items():
            emp = emps.get(key)
            if not emp:
                marks.append(mark | {"note": "Firma konnte nicht angelegt werden"})
                continue
            if emp.get("careers_url") and url_key(emp["careers_url"]) != url_key(c["url"]):
                marks.append(mark | {"employer_id": emp["id"], "note": "gleichnamige Firma mit anderer Karriereseite"})
                continue
            if not emp.get("careers_url") or emp.get("lat") is None:
                upd = {"careers_url": c["url"]} | ({"lat": pos[0], "lon": pos[1], "city": emp.get("city") or city}
                                                   if pos and emp.get("lat") is None else {})
                patches.append((emp["id"], upd))
                emp |= upd
            for j in jobs:
                j.company = emp["name"]
            save[c["url"]], url_to_eid[c["url"]], by_id[emp["id"]] = (jobs, kind, errors), emp["id"], emp
            known[url_key(c["url"])] = emp["id"]
            marks.append(mark | {"employer_id": emp["id"], "note": "angelegt"})
            added += 1
            jobs_total += len(jobs)
        with ThreadPoolExecutor(max_workers=8) as ex:
            list(ex.map(lambda p: d.patch("employers", f"id=eq.{p[0]}", p[1]), patches))
        save_pages(d, save, url_to_eid, by_id, set())
        save_places(d, places)
        cols = ("url", "kind", "checked_at", "jobs", "german", "employer_id", "note")
        d.upsert("ats_candidates", [{k: m.get(k) for k in cols} for m in marks], "url")
        print(f"  {min(i + 300, len(todo))} von {len(todo)} geprüft: bisher {added} Firmen neu, {jobs_total} Stellen "
              f"({time.time() - t0:.0f}s)")
    print(f"Katalog fertig: {added} Firmen neu, {jobs_total} Stellen ({time.time() - t0:.0f}s)")


def regular_run(d: DB):
    users = due_users(d)
    print(f"Fällige Nutzer: {len(users)}")
    if not users:
        return
    uids = [u["user_id"] for u in users]
    links = get_in(d, "user_employers", "user_id", uids,
                   "user_id,employer_id,created_at,updated_at,active,careers_url,careers_status", "&active=eq.true")
    employers = {e["id"]: e for e in get_in(d, "employers", "id", {l["employer_id"] for l in links},
                                            "id,name,careers_url,website,logo_url,city,baseline_at,crawler_count,size,"
                                            "crawler_status,crawler_checked_at")}
    settle_stuck(d, links, employers)  # nur Abgleich mit der Datenbank; gesucht wird im zentralen Abruf (central_search)
    targets = {}
    for l in links:
        e = employers.get(l["employer_id"])
        if e:
            l["url"] = link_url(l, e)
            targets[l["url"]] = e["name"]
    # Der Abendlauf liest keine Karriereseite selbst: Alle Stellen kommen aus dem zentralen Abruf (täglich ab 10 Uhr),
    # der jede Seite einmal für alle Nutzer liest. Seiten, die er heute nicht fehlerfrei lesen konnte oder die erst
    # seitdem dazukamen, liest er am nächsten Tag; ihre schon gefundenen Treffer bleiben stehen.
    emp_of = {}
    for l in links:
        e = employers.get(l["employer_id"])
        if e and l.get("url") and read_recently(e, l["url"], RUN_FRESH_HOURS):
            emp_of[l["url"]] = e
    stored = cached_jobs(d, list({e["id"]: e for e in emp_of.values()}.values())) if emp_of and not DRY else {}
    cached = {url: (stored.get(url, []), "gespeichert", []) for url in emp_of}
    thin = sum(1 for url, e in emp_of.items() if len(stored.get(url) or []) < 0.8 * (e.get("crawler_count") or 0))
    print(f"Karriereseiten aus dem zentralen Abruf: {len(cached)} von {len(targets)}"
          f" ({len(targets) - len(cached)} heute nicht gelesen oder gestört, kommen morgen"
          + (f"; {thin} mit weniger Stellen als zuletzt gezählt" if thin else "") + ")")
    pages: dict = {}
    early: set = set()

    # Stellen speichern und Zustand je Firma
    url_to_eid = {}
    for l in links:
        url_to_eid.setdefault(l.get("url"), l["employer_id"])
    save_pages(d, pages, url_to_eid, employers, early)
    pages.update(cached)  # erst nach dem Speichern: gespeicherte Stellen bekommen kein neues last_seen

    # Karriereseiten ohne oder (Konzern) mit auffällig wenigen Stellen: zusätzlich die Jobbörse nach dem Firmennamen
    firms = [(l.get("url"), e["name"], e.get("city"), e.get("size")) for l in links
             for e in [employers.get(l["employer_id"])] if e and is_real_careers(l.get("url")) and l.get("url") not in early]
    for url, jobs in aa_fill(pages, firms).items():
        old = pages.get(url, ([], "", []))
        pages[url] = (old[0] + jobs, old[1], old[2])

    for u in users:
        try:
            user_run(d, u, [l for l in links if l["user_id"] == u["user_id"]], employers, pages)
        except Exception as ex:  # noqa: BLE001
            print(f"  Nutzerlauf: Fehler {type(ex).__name__}")


GENERIC_NAME = re.compile(r"\b(group|gruppe|holding|deutschland|germany|international|europe|gesellschaft)\b")


def name_core(name: str) -> str:
    """Kern eines Firmennamens zum Erkennen von Dubletten: ohne Rechtsform, Klammerzusatz und Wörter wie Group."""
    n = norm_name(re.sub(r"\([^)]*\)", " ", name or ""))
    return re.sub(r"\s+", " ", GENERIC_NAME.sub(" ", n)).strip() or n


def catalog_news(d: DB, profile: dict) -> int:
    """Firmen, die seit dem Startscan in den gemeinsamen Katalog gekommen sind (Recherche anderer Nutzer, Jobbörse,
    Reparaturen), zur Firmenliste hinzufügen, wenn Branche, Umkreis und die KI-Prüfung passen. Ohne das sähe ein
    Nutzer nur die Firmen, die es am Tag seines Startscans schon gab. Entfernte Firmen kommen nicht zurück."""
    uid, industries = profile["user_id"], profile.get("industries") or []
    radius = profile.get("radius_km") or 25
    centers = [x["center"] for x in profile_sites(profile) if x["center"]]
    if DRY or not centers:
        return 0
    start = d.get("scans", f"select=created_at&user_id=eq.{uid}&kind=eq.start&order=created_at.desc&limit=1")
    marks = [x for x in (profile.get("catalog_seen_at"), start[0]["created_at"] if start else None) if x]
    if not marks:
        return 0
    since, stamp = max(marks), now().isoformat()
    arr = "{" + ",".join('"' + i.replace('"', "") + '"' for i in industries) + "}"
    rows = {}
    for lat, lon in (centers if industries else []):
        dlat, dlon = radius / 111, radius / (111 * max(0.2, math.cos(math.radians(lat))))
        for r in d.get("employers", f"select={EMP_COLS}&industries=ov.{quote(arr)}&created_at=gt.{quote(since)}"
                                    f"&lat=gte.{lat - dlat}&lat=lte.{lat + dlat}&lon=gte.{lon - dlon}&lon=lte.{lon + dlon}"):
            rows[r["id"]] = r
    rows = list(rows.values())
    mine = d.get("user_employers", f"select=employer_id,employers(name)&user_id=eq.{uid}")
    have = {r["employer_id"] for r in mine}
    cores = {name_core((r.get("employers") or {}).get("name") or "") for r in mine}
    found = {}
    for r in rows:
        km = min(D.km_between(c, (r["lat"], r["lon"])) for c in centers)
        core = name_core(r["name"])
        if km <= radius and r["id"] not in have and core not in cores:  # "BMW Group" neben "BMW" ist dieselbe Firma
            cores.add(core)
            found[r["id"]] = {"name": r["name"], "city": r.get("city"), "km": round(km, 1),
                              "careers_url": r.get("careers_url"), "info": ", ".join(r.get("industries") or [])}
    keep = screen(profile, found) if found else {}
    # Firmen aus dem Bestand mit passenden Stellen im Umkreis, wie im Startscan, unabhängig von Branchen: so kommen
    # neu aufgenommene Firmen (z. B. ohne Branchenangabe) auch zu bestehenden Nutzern. Der Titel passt schon, daher ohne KI.
    stock = 0
    for c in centers:
        for f in stored_employers(d, profile, c, radius).values():
            core = name_core(f["name"])
            if f["km"] <= radius and f["id"] not in have and f["id"] not in keep and core not in cores:
                cores.add(core)
                keep[f["id"]] = {"name": f["name"], "city": f.get("city"), "km": f["km"], "careers_url": f.get("careers_url")}
                stock += 1
    new = [{"user_id": uid, "employer_id": eid, "origin": "scan", "active": True, "distance_km": f["km"],
            "found_via": "katalog", "careers_url": f["careers_url"] if is_real_careers(f["careers_url"]) else None,
            "careers_status": "ok" if is_real_careers(f["careers_url"]) else "missing",
            "careers_note": None if is_real_careers(f["careers_url"]) else "Neu im Firmenkatalog, Karriereseite noch nicht gesucht"}
           for eid, f in keep.items()]
    if new:
        d.insert_ignore("user_employers", new, "user_id,employer_id")
    d.patch("search_profiles", f"user_id=eq.{uid}", {"catalog_seen_at": stamp})
    if found or stock:
        print(f"  Neu für diese Suche: {len(new)} Firmen ({stock} mit passenden Stellen im Bestand)")
    return len(new)


def weekly_research(d: DB, profile: dict) -> int:
    """Einmal pro Woche sucht die KI weitere Arbeitgeber im Umkreis, die die Person noch nicht hat (central_search).
    Neue Firmen kommen in ihre Liste und in den gemeinsamen Katalog; ihre Karriereseiten liest der zentrale Abruf
    gleich danach (fehlt die Seite, sucht sie repair_missing). So wächst die Liste auch nach dem Startscan."""
    uid = profile["user_id"]
    radius = profile.get("radius_km") or 25
    sites = [x for x in profile_sites(profile) if x["center"]]
    if not sites:
        return 0
    mine = d.get("user_employers", f"select=employer_id,employers(name)&user_id=eq.{uid}")
    names = [(r.get("employers") or {}).get("name") or "" for r in mine]
    cores = {name_core(n) for n in names if n}
    site = sites[0]
    center = site["center"]
    found = {}
    for e in ai.research_employers(site_profile(profile, site), names[:300], searches=WEEKLY_SEARCHES, limit=25):
        key = norm_name(e["name"])
        if not key or C.AGENCY_PATTERN.search(e["name"]) or name_core(e["name"]) in cores:
            continue
        pos = D.geocode_cached(f"{e.get('city') or site['name']}, Deutschland")
        km = round(D.km_between(center, pos), 1) if pos else None
        if km is None or km > radius:
            continue
        cores.add(name_core(e["name"]))
        found[key] = {"name": e["name"], "city": e.get("city") or None, "website": e.get("website") or None,
                      "careers_url": D.board_root(e.get("careers_url")) or None, "size": e.get("size") or None,
                      "km": km, "lat": pos[0], "lon": pos[1], "source": "ki"}
    if not found:
        return 0
    emp = ensure_employers(d, found)
    rows = []
    for k, f in found.items():
        e = emp.get(k)
        if not e:
            continue
        url = e.get("careers_url") or f.get("careers_url")
        ok = is_real_careers(url)
        rows.append({"user_id": uid, "employer_id": e["id"], "origin": "scan", "active": True, "distance_km": f["km"],
                     "found_via": "ki", "careers_url": url if ok else None, "careers_status": "ok" if ok else "missing",
                     "careers_note": None if ok else "Neu von der KI gefunden, Karriereseite noch nicht gesucht"})
    if rows:
        d.insert_ignore("user_employers", rows, "user_id,employer_id")
    print(f"  KI-Suche im Umkreis: {len(rows)} neue Firmen")
    return len(rows)


def user_run(d: DB, profile: dict, links: list, employers: dict, pages: dict):
    uid = profile["user_id"]
    print("Nutzerlauf gestartet")
    used0 = dict(ai.USAGE)
    places = {p["ort"]: p["km"] for p in (profile.get("places") or []) if p.get("ort")}
    last = profile.get("last_scan_at")
    known = {r["posting_url"] for r in d.get("user_postings", f"select=posting_url&user_id=eq.{uid}")}
    ensure_fields(d, uid, profile)

    # neue Firmen und Stellen der letzten Tage aus der Jobbörse
    aa_jobs, found, more_places, _errors = aa_for_profile(profile, days=7)
    for k, v in more_places.items():
        places.setdefault(k, v)
    new_emp = ensure_employers(d, found)
    fresh_links = [{"user_id": uid, "employer_id": new_emp[k]["id"], "origin": "scan", "active": True,
                    "distance_km": f.get("km"), "found_via": "arbeitsagentur", "careers_status": "missing",
                    "careers_note": "Neu über die Jobbörse, Karriereseite noch nicht gesucht"}
                   for k, f in found.items() if k in new_emp]
    if fresh_links and not DRY:
        d.insert_ignore("user_employers", fresh_links, "user_id,employer_id")
    catalog_news(d, profile)
    mine = {norm_name(employers[l["employer_id"]]["name"]): employers[l["employer_id"]]
            for l in links if l["employer_id"] in employers}
    store_postings(d, [posting_row(j, (e or {}).get("id"), e) for j in aa_jobs
                       for e in [mine.get(norm_name(j.company or "")) or new_emp.get(norm_name(j.company or ""))]])

    # Firmen, deren Karriereseite bis zu diesem Lauf nie Stellen geliefert hat (Leser kaputt, Link falsch) und jetzt
    # zum ersten Mal liefert: Diese Stellen sind meist längst offen und werden still gespeichert. Firmen, die schon
    # einmal Stellen hatten oder sauber "keine offenen Stellen" gemeldet haben, melden Neues ganz normal.
    had_jobs = set()
    if last:
        eids = {l["employer_id"] for l in links}
        had_jobs = {r["employer_id"] for r in get_in(d, "postings", "employer_id", eids, "employer_id,url",
                                                     f"&first_seen=lt.{quote(last, safe='')}")
                    if "arbeitsagentur.de" not in (r.get("url") or "")}

    # Verknüpfungen, die der letzte Lauf selbst angelegt hat (neue Firmen aus Bestand oder Jobbörse), liest erst
    # dieser Lauf: ihre Stellen sind meist längst offen und gelten nicht als neu
    def _ts(v):
        return datetime.fromisoformat(str(v).replace("Z", "+00:00")) if v else None
    linked_cut = _ts(last) - timedelta(hours=2) if last else None

    candidates = []  # (Job, still, Ort der Firma, Firmen-ID) – still: speichern, aber nicht melden
    for l in links:
        e = employers.get(l["employer_id"])
        res = pages.get(l.get("url"))
        if not e or not res:
            continue
        first_jobs = (e.get("crawler_status") or "ok") != "ok" and e["id"] not in had_jobs
        never_read = l.get("url") == e.get("careers_url") and (not e.get("baseline_at") or first_jobs)
        moved = bool(portal_of(res[2]))  # Stellenliste gerade erst gefunden: bestehende Stellen nicht als neu melden
        silent = (last is None or never_read or moved or _ts(l["created_at"]) > linked_cut
                  or (l.get("updated_at") or "") > last)
        for j in res[0]:
            if j.title and j.url:
                candidates.append((j, silent, e.get("city"), e["id"]))
    for j in aa_jobs:
        candidates.append((j, False, None, None))
    # Listen, die über den Umkreis hinaus reichen (Konzerne): dort sagt eine Stelle ohne Ort nichts über den Ort
    page_jobs, page_city = {}, {}
    for l in links:
        e, res = employers.get(l["employer_id"]), pages.get(l.get("url"))
        if e and res:
            page_jobs[l["url"]], page_city[l["url"]] = res[0], e.get("city")
    spread_urls = spread_lists(page_jobs, profile, places, page_city)
    spread_eids = {l["employer_id"] for l in links if l.get("url") in spread_urls}

    # Neu ist nur, was seit der letzten Prüfung erstmals aufgetaucht ist. Stellen, die damals schon da waren, aber
    # nicht geprüft wurden (die KI prüft je Scan nur eine begrenzte Zahl), werden still gespeichert, nicht gemeldet.
    seen_before = set()
    if last:
        since = datetime.fromisoformat(last)
        open_urls = {j.url for j, _s, _c, _e in candidates if j.url and j.url not in known}
        for r in get_in(d, "postings", "url", open_urls, "url,first_seen"):
            if r.get("first_seen") and datetime.fromisoformat(r["first_seen"]) < since:
                seen_before.add(r["url"])

    # Sprung: Taucht bei einer Firma auf einmal ein großer Teil ihrer Stellen erstmals auf, liest der Leser meist nur
    # mehr als vorher (ganze Liste statt erster Seite, Seite zum ersten Mal gelesen). Diese Stellen sind längst offen:
    # still speichern, nicht als neu melden.
    total, fresh = {}, {}
    for j, _s, _c, eid in candidates:
        if eid is not None:
            total[eid] = total.get(eid, 0) + 1
            if j.url not in known and j.url not in seen_before:
                fresh[eid] = fresh.get(eid, 0) + 1
    jump = {eid for eid, n in fresh.items() if n >= JUMP_MIN and n > JUMP_SHARE * total[eid]}
    if jump:
        print(f"  Sprung bei {len(jump)} Firmen: {sum(fresh[e] for e in jump)} Stellen still gespeichert")

    hits, quiet = [], []
    for j, silent, city, eid in candidates:
        if j.url in known:
            continue
        silent = silent or j.url in seen_before or eid in jump
        c = classify(j, profile, places, city, eid in spread_eids)
        if not c:
            continue
        too_old = j.posted is not None and (date.today() - j.posted).days > MAX_AGE_MAIL_DAYS
        (quiet if silent or too_old else hits).append((j, *c))
        known.add(j.url)
    hits = judge(d, uid, profile, dedupe(hits), JUDGE_MAX_RUN)
    quiet = judge(d, uid, profile, dedupe(quiet), JUDGE_MAX_RUN)

    pos = locate(d, [h[0].url for h in hits + quiet])
    hits, quiet = drop_far(d, uid, profile, hits, pos), drop_far(d, uid, profile, quiet, pos)
    hits, quiet, moved = known_twins(d, uid, hits, quiet)
    ranked = sorted(hits, key=lambda h: -h[1])
    # Ohne Abo: nur die besten FREE_MAIL_JOBS neuen Stellen offen, alle weiteren (auch still gespeicherte) gesperrt
    lock = LOCK_FREE and not profile.get("_paid")
    open_urls_free = {h[0].url for h in ranked[:FREE_MAIL_JOBS]} if lock else None
    def locked(url: str) -> bool:
        return open_urls_free is not None and url not in open_urls_free
    if not DRY:
        t = now().isoformat()
        rows = [{"user_id": uid, "posting_url": j.url, "status": "neu", "origin": "scan", "score": sc,
                 "match_note": note or None, "notified_at": t, "locked": locked(j.url)} for j, sc, note in hits]
        rows += [{"user_id": uid, "posting_url": j.url, "status": "gesehen", "origin": "scan", "score": sc,
                  "match_note": note or None, "notified_at": None, "locked": locked(j.url)} for j, sc, note in quiet]
        rows += [{"user_id": uid, "posting_url": h[0].url, "status": st, "origin": "scan", "score": h[1],
                  "match_note": h[2] or None, "notified_at": None, "locked": False} for h, _old, st in moved]
        if rows:
            d.insert_ignore("user_postings", rows, "user_id,posting_url")
        for _h, old_url, _st in moved:
            d.delete("user_postings", f"user_id=eq.{uid}&posting_url=eq.{quote(old_url, safe='')}"
                                      f"&status=in.(neu,gesehen)")

    n_emp = len(links) + len(fresh_links)
    if hits and profile.get("mail_off"):
        print("  Mails abbestellt: keine Mail")
    elif hits:
        email = auth_email(d, uid)
        since = f"dem {datetime.fromisoformat(last).strftime('%d.%m.')}" if last else "deinem Startscan"
        shown = FREE_MAIL_JOBS if lock else MAIL_MAX
        top, more = ranked[:shown], max(0, len(ranked) - shown)
        upsell = None
        if lock and more:
            upsell = (f"{plural(more, 'weitere neue Stelle', 'weitere neue Stellen')} im Abo",
                      f"Kostenlos zeigen wir dir freitags die {FREE_MAIL_JOBS} besten neuen Stellen. Mit dem Abo siehst "
                      f"du alle {len(hits)} und bekommst neue Stellen jeden Tag, bevor andere sich bewerben.",
                      "/dashboard/abo")
        subject = f"Du hast {plural(len(hits), 'neue Stelle', 'neue Stellen')}"
        title = f"{plural(len(hits), 'neue Stelle', 'neue Stellen')} für dich"
        preheader = f"Wir haben die Karriereseiten von {plural(n_emp, 'Firma', 'Firmen')} für dich geprüft."
        intro = (f"Wir haben die Karriereseiten von {plural(n_emp, 'Firma', 'Firmen')} geprüft. "
                 f"{'Diese Stelle ist' if len(hits) == 1 else 'Diese Stellen sind'} seit {since} neu und "
                 f"{'passt' if len(hits) == 1 else 'passen'} zu deinem Profil.")
        freq = SCHEDULE_TEXT.get(profile["frequency"], "regelmäßig")
        footer = (f"Du bekommst diese Mail, weil du ein Suchprofil bei Stellen-Scan hast. Wir prüfen deine Firmen "
                  f"{freq} und schreiben dir nur, wenn es neue passende Stellen gibt.")
        note = None
        if not profile.get("_paid") and not DRY and not d.get(
                "scans", f"select=id&user_id=eq.{uid}&kind=eq.regular&limit=1"):
            note = ("Ab jetzt jeden Freitag kostenlos neue Stellen",
                    "Stellen-Scan prüft deine Firmen ab jetzt jede Woche und schickt dir freitags neue, passende "
                    "Stellen, auch ohne Abo. Wenn du das nicht möchtest, kannst du die Mails unten mit einem Klick "
                    "abbestellen.")
        if email:
            unsub = unsubscribe_url(profile)
            send_mail(email, subject, mail_html(
                title, intro, [(j, n) for j, _sc, n in top], footer,
                cta=(f"Alle {len(hits)} im Dashboard ansehen" if more and not lock else "Im Dashboard ansehen", "/dashboard"),
                more=0 if lock else more, upsell=upsell, preheader=preheader, unsubscribe=unsub, note=note), unsub)
    print(f"  {len(hits)} neu gemeldet, {len(quiet)} still gespeichert; {ai_cost(used0)}")

    if not DRY:
        t = now()
        nxt = next_scan_at(profile.get("frequency"), t)
        d.patch("search_profiles", f"user_id=eq.{uid}",
                {"last_scan_at": t.isoformat(), "next_scan_at": nxt.isoformat(),
                 "places": [{"ort": k, "km": v} for k, v in sorted(places.items(), key=lambda x: x[1])[:400]]})
        d.insert_ignore("scans", [{"user_id": uid, "kind": "regular", "status": "done", "step": 5, "phase": "Fertig",
                                   "employers_found": n_emp, "pages_read": len(links), "pages_total": len(links),
                                   "postings_found": len(hits), "created_at": t.isoformat(),
                                   "started_at": t.isoformat(), "finished_at": now().isoformat()}], "id")


# ---------------------------------------------------------------- Worker und Testmodus

def worker(regular: bool, poll: float = 3.0):
    d = db()
    # Scans, die bei einem Absturz hängen geblieben sind, als fehlgeschlagen markieren
    stale = (now() - timedelta(hours=2)).isoformat()
    d.patch("scans", f"status=eq.running&started_at=lt.{quote(stale)}",
            {"status": "failed", "error": "Scan wurde unterbrochen. Bitte neu starten.", "finished_at": now().isoformat()})
    print(f"Worker läuft. KI: {ai.describe()}, "
          f"Browser: {'ja' if has_browser() else 'nein'}. Warte auf Startscans …", flush=True)

    if regular:
        def loop():
            while True:
                try:
                    regular_run(db())
                except Exception as e:  # noqa: BLE001
                    print(f"Regelmäßiger Lauf: Fehler {type(e).__name__}", flush=True)
                time.sleep(3600)
        threading.Thread(target=loop, daemon=True).start()

    while True:
        try:
            for scan in d.get("scans", "status=eq.queued&kind=eq.start&order=created_at.asc&limit=5"):
                if claim_scan(d, scan["id"]):
                    start_scan(d, scan)
                    sys.stdout.flush()
        except Exception as e:  # noqa: BLE001
            print(f"Worker: {type(e).__name__}", flush=True)
            time.sleep(10)
        time.sleep(poll)


def pending(d: DB):
    """Gibt es Arbeit? Für GitHub Actions: erst nachsehen, dann Browser und Pakete installieren (spart Minuten).
    Schreibt start=… und regular=… nach $GITHUB_OUTPUT."""
    start = len(d.get("scans", "select=id&status=eq.queued&kind=eq.start&limit=50"))
    regular = len(due_users(d))
    print(f"Wartende Startscans: {start}, fällige Nutzer: {regular}")
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a", encoding="utf-8") as f:
            f.write(f"start={start}\nregular={regular}\n")


def probe(location: str, roles: list[str], radius: int, limit: int, industries: list[str], use_ai: bool):
    """Firmensuche und Karriereseiten ohne Datenbank ausprobieren. Mit --ai: ähnliche Jobtitel und KI-Auswahl
    (kostet etwas Guthaben, aber keine Websuche)."""
    profile = {"location": location, "roles": roles, "radius_km": radius, "industries": industries}
    t0 = time.time()
    center = D.geocode(location)
    print(f"Mittelpunkt: {center}")
    if use_ai and ai.enabled():
        profile["role_variants"] = ai.expand_roles(roles)
        print(f"Ähnliche Jobtitel: {', '.join(profile['role_variants'])}")
    _jobs, found, _places, errors = aa_for_profile(profile, pages=1)
    print(f"Arbeitsagentur: {len(found)} Firmen {errors[:1]} ({time.time() - t0:.0f}s)")
    if use_ai and ai.enabled():
        sample = {norm_name(j.company or ""): j.title for j in _jobs}
        for k, f in found.items():
            f["info"] = f"schreibt aus: {sample.get(k, '')}"
        aa_keep = screen(profile, found)
        print(f"KI-Auswahl Arbeitsagentur: {len(aa_keep)} von {len(found)} passen. Aussortiert: "
              f"{', '.join(f['name'] for k, f in found.items() if k not in aa_keep)[:600]}")
        return
    items = [{"name": f["name"], "via": "AA"} for f in list(found.values())[:limit]]
    with ThreadPoolExecutor(max_workers=8) as ex:
        results = list(ex.map(resolve_careers, items))
    for it, r in zip(items, results):
        mark = "✓" if r["ok"] else ("✗" if not r["careers_url"] else "!")
        print(f"  {mark} [{it['via']}] {it['name'][:40]:40} {r['careers_url'] or '-'}  {r['note']}")
    ok = sum(1 for r in results if r["ok"])
    print(f"{ok} von {len(items)} Karriereseiten ohne KI gefunden ({time.time() - t0:.0f}s)")


def main():
    global DRY
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["start", "run", "worker", "probe", "pending", "crawl", "katalog"])
    ap.add_argument("--no-collect", action="store_true")  # katalog: nur gespeicherte Kandidaten prüfen
    ap.add_argument("--scan-id")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--regular", action="store_true")
    ap.add_argument("--location", default="Neubiberg")
    ap.add_argument("--roles", default="Konstrukteur")
    ap.add_argument("--radius", type=int, default=25)
    ap.add_argument("--limit", type=int, default=16)  # probe: Firmen; crawl: höchstens so viele Seiten (ohne Angabe alle)
    ap.add_argument("--industries", default="")
    ap.add_argument("--ai", action="store_true")
    args = ap.parse_args()
    DRY = args.dry_run
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)

    if args.mode == "probe":
        return probe(args.location, [r.strip() for r in args.roles.split(",") if r.strip()], args.radius, args.limit,
                     [i.strip() for i in args.industries.split(",") if i.strip()], args.ai)
    if args.mode == "worker":
        return worker(args.regular)
    d = db()
    if args.mode == "pending":
        return pending(d)
    if args.mode == "crawl":
        return central_crawl(d, args.limit if "--limit" in sys.argv else None)
    if args.mode == "katalog":
        return ats_catalog_run(d, args.limit if "--limit" in sys.argv else None, not args.no_collect)
    query = f"id=eq.{args.scan_id}" if args.scan_id else "status=eq.queued&kind=eq.start&order=created_at.asc&limit=20"
    for scan in d.get("scans", query):
        if scan["status"] == "queued" and (DRY or claim_scan(d, scan["id"])):
            start_scan(d, scan)
    if args.mode == "run":
        regular_run(d)


if __name__ == "__main__":
    main()
