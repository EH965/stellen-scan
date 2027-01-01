"""Optionale Exa-Recherche: nur Hinweise auf echte Arbeitgeberseiten, nie ungeprüfte Jobs.

Jeder Versuch reserviert vor dem HTTP-Aufruf einen Monatsplatz in Supabase; damit gilt
das Budget auch für parallele GitHub-Runner und lokale Worker. Bei Fehlern kein Retry.
"""
from __future__ import annotations

import ipaddress
import os
import re
from urllib.parse import urlsplit, urlunsplit

import requests

MAX_SEARCHES = 3
MAX_RESULTS = 10
MAX_MONTHLY_REQUESTS = 2000  # zusätzliche Absicherung in der SQL-Funktion, ca. $8 bei $0.004/Suche
ENDPOINT = "https://api.exa.ai/search"
EXCLUDE = ("indeed.com", "indeed.de", "stepstone.de", "stepstone.com", "linkedin.com", "xing.com",
           "arbeitsagentur.de", "glassdoor.de", "glassdoor.com", "monster.de", "jooble.org", "jobrapido.com",
           "stellenanzeigen.de", "meinestadt.de", "kimeta.de", "jobware.de", "talent.com", "adzuna.de",
           "stellenonline.de", "jobs.de", "jobvector.de", "joblift.de", "google.com", "facebook.com",
           "instagram.com", "youtube.com", "kununu.com", "wikipedia.org")


def enabled_for(uid: str) -> bool:
    # Pilot standardmäßig nur für den eigenen Testaccount. Öffentliche Aktivierung bewusst separat.
    return bool(uid and os.environ.get("EXA_API_KEY", "").strip()) and (
        uid == os.environ.get("SCAN_EXA_TEST_USER_ID", "").strip() or
        os.environ.get("SCAN_EXA_PUBLIC", "").lower() == "true")


def _terms(values) -> list[str]:
    # Nur kurze Berufsbegriffe; keine E-Mail-Adressen, Telefonnummern oder sonstige Freitextdaten.
    return list(dict.fromkeys(t for x in values or [] if isinstance(x, str)
                              and (t := " ".join(x.split())) and len(t) <= 90
                              and re.fullmatch(r"[\w äöüÄÖÜß&+./()\-]+", t)
                              and not re.search(r"\d{5,}", t)))


def queries(profile: dict, locations: list[str]) -> list[str]:
    roles = _terms(profile.get("roles"))
    variants = _terms(profile.get("role_variants"))
    if not roles:
        return []
    # Nur Ortsnamen, keine genauen Koordinaten, Kontodaten oder Nutzer-ID.
    places = [p for p in _terms([re.sub(r"\b\d{5}\b", "", s) for s in locations if isinstance(s, str)])
              if not re.search(r"\b\d{2,}\b", p)]
    if not places:
        return []
    radius = min(200, max(1, int(profile.get("radius_km") or 25)))
    plan = []
    for place in places[:MAX_SEARCHES]:
        plan.append((place, roles[:4], "aktuelle konkrete Stellenangebote"))
    if variants:
        plan.append((places[0], variants[:5], "aktuelle Stellenangebote für verwandte Berufe"))
    plan.append((places[0], (roles[4:] + variants[5:] + roles[:4] + variants[:3])[:6],
                 "Karriereseiten und offene Stellen bei lokalen Arbeitgebern, auch kleine Betriebe"))
    return [f"{intent} für {', '.join(terms)} im Umkreis von {radius} km um {place}, Deutschland. "
            "Originalseite des Arbeitgebers oder dessen Bewerbungsportal, keine Jobbörse und keine Personalvermittlung."
            for place, terms, intent in plan[:MAX_SEARCHES] if terms]


def result_url(value) -> str | None:
    if not isinstance(value, str) or len(value) > 2048:
        return None
    try:
        u = urlsplit(value)
        host = (u.hostname or "").lower().rstrip(".")
        try:
            ipaddress.ip_address(host)
            return None  # Nur öffentliche Arbeitgeber-Domains, keine IP-Literale
        except ValueError:
            pass
        if (u.scheme not in ("http", "https") or not host or "." not in host or u.username or u.password
                or u.port not in (None, 80, 443) or any(host == d or host.endswith("." + d) for d in EXCLUDE)
                or host.endswith((".local", ".internal", ".localhost"))):
            return None
        return urlunsplit((u.scheme, u.netloc, u.path or "/", u.query, ""))
    except ValueError:
        return None


def search(d, uid: str, profile: dict, locations: list[str]) -> list[dict]:
    if not enabled_for(uid):
        return []
    rows = {}
    calls = 0
    for query in queries(profile, locations):
        try:
            # Fail closed: ohne Migration/DB oder bei ausgeschöpftem Budget kein Exa-Aufruf.
            if d.rpc("reserve_exa_search", {}) is not True:
                print("  Exa: Monatslimit erreicht; bestehende Quellen laufen weiter")
                break
        except Exception:
            print("  Exa: Budgetprüfung nicht verfügbar; Suche sicher übersprungen")
            break
        calls += 1
        try:
            response = requests.post(ENDPOINT, headers={"x-api-key": os.environ["EXA_API_KEY"]},
                                     json={"query": query, "type": "lite", "numResults": MAX_RESULTS,
                                           "excludeDomains": list(EXCLUDE), "userLocation": "DE",
                                           "contents": {"highlights": {"maxCharacters": 1200}}},
                                     timeout=(5, 15), allow_redirects=False)
            if response.status_code != 200:
                print(f"  Exa: HTTP {response.status_code}; keine Wiederholung, übrige Quellen laufen weiter")
                break
            data = response.json()
            results = data.get("results", []) if isinstance(data, dict) else []
            if not isinstance(results, list):
                break
            for row in results[:MAX_RESULTS]:
                if not isinstance(row, dict) or not (url := result_url(row.get("url"))) or url in rows:
                    continue
                highlights = row.get("highlights") or []
                snippet = " ".join(str(h) for h in highlights) if isinstance(highlights, list) else ""
                rows[url] = {"url": url, "title": str(row.get("title") or "")[:300], "text": snippet[:1500]}
        except (requests.RequestException, ValueError, TypeError):
            print("  Exa: nicht verfügbar; keine Wiederholung, übrige Quellen laufen weiter")
            break
    print(f"  Exa: {calls} Suchversuche, {len(rows)} eindeutige Kandidatenlinks")
    return list(rows.values())
