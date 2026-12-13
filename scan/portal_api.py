"""Stellen über die Datenschnittstelle lesen, die eine Karriereseite selbst benutzt.

Große Portale (Eightfold, Phenom, Avature, eigene Portale von Konzernen) laden ihre Stellenliste per JavaScript
von einer JSON-Schnittstelle und zeigen davon nur die erste Seite. Statt Knöpfe zu klicken, liest der Browser
diese Antworten mit, erkennt darin die Liste der Stellen und fragt die Schnittstelle dann Seite für Seite ab,
genau so, wie es die Seite beim Blättern tut (gleiche Adresse, gleiche Filter, gleiche Sitzung).

Außerdem: Blättern über Seitenparameter in Links (?pageNum=2, ?jobOffset=12) und größere Seiten (?itemsPerPage=100)
für Portale, die ihre Liste fertig als HTML ausliefern.
"""
from __future__ import annotations

import json
import re
import time
from datetime import datetime, timezone
from urllib.parse import parse_qsl, urlencode, urljoin, urlparse, urlunparse

MAX_JOBS = 4000        # je Karriereseite; große Konzerne haben in Deutschland selten mehr
MAX_REQUESTS = 250     # Folgeabfragen je Schnittstelle bzw. Folgeseiten je Liste (manche liefern nur 10 je Abfrage)
PAGING_SECONDS = 170   # so lange höchstens blättern; der Abruf einer Firma bricht nach 300 s ab (saas.read_pages)

# Feldnamen, zuerst genau (ohne Groß-/Kleinschreibung), dann nach Muster ("PositionTitle", "displayJobTitle")
TITLE_KEYS = ("title", "jobTitle", "job_title", "name", "positionTitle", "postingTitle", "displayJobTitle",
              "displayName", "text", "jobName", "position", "titel")
TITLE_FUZZY, TITLE_NOT = re.compile(r"title|titel"), re.compile(r"sub|seo|meta|page|site|short")
URL_KEYS = ("url", "jobUrl", "job_url", "canonicalPositionUrl", "absolute_url", "absoluteUrl", "positionUrl",
            "positionUri", "detailUrl", "detailsUrl", "link", "href", "jobPostingUrl", "externalUrl", "externalPath",
            "hostedUrl", "publicUrl", "jobDetailUrl", "seoUrl", "applyUrl", "apply_url", "slug")
URL_FUZZY, URL_NOT = re.compile(r"(url|uri|link|href)$"), re.compile(r"logo|image|img|icon|video|photo|thumb|apply|"
                                                                     r"share|social|avatar|banner")
ID_KEYS = ("jobSeqNo", "id", "jobId", "job_id", "reqId", "requisitionId", "jobReqId", "ats_job_id", "jobPostingId",
           "displayJobId", "refNumber", "postingId", "positionId", "uuid")
LOC_KEYS = ("location", "locations", "city", "cities", "primaryLocation", "locationsText", "jobLocation",
            "positionLocation", "address", "workLocation", "location_name", "locationName", "place", "standort",
            "ort", "multi_location", "formattedLocation")
LOC_FUZZY, LOC_NOT = re.compile(r"location|city|standort|arbeitsort"), re.compile(r"code|id$|count|flexib|option|"
                                                                                    r"type|remote")
DATE_KEYS = ("datePosted", "postedDate", "posted_date", "publishDate", "publicationStartDate", "publishedAt",
             "postingEffectiveDate", "postedOn", "postedTs", "createdAt", "creationTs", "creationDate",
             "releasedDate", "t_create", "date")
DATE_FUZZY, DATE_NOT = re.compile(r"publi|posted|created|creation"), re.compile(r"expir|end|updat|modif|close")
TOTAL_KEYS = ("total", "totalCount", "total_count", "totalHits", "totalResults", "totalSize", "numFound",
              "jobsCount", "totalJobs", "resultCount", "hitCount", "totalElements", "totalItems", "nbHits",
              "searchResultCountAll", "count")
TOTAL_FUZZY = re.compile(r"total|countall")
OFFSET_KEYS = ("start", "offset", "from", "skip", "startIndex", "jobOffset", "startrow", "first", "firstItem",
               "begin")
PAGE_KEYS = ("page", "pageNumber", "pageNum", "currentPage", "pageIndex", "pageNo", "seite", "p", "pg")
SIZE_KEYS = ("num", "limit", "size", "pageSize", "page_size", "rows", "per_page", "perPage", "hitsPerPage",
             "itemsPerPage", "folderRecordsPerPage", "maxResults", "max", "resultsPerPage", "countItem", "count")
NOT_JOBS = re.compile(r"option|facet|filter|autocomplete|suggest|typeahead|config|translation|settings|consent|"
                      r"usercentrics|cookie|analytics|tracking|i18n|locale|menu|navigation", re.I)
# Wörter, an denen man Stellentitel erkennt; Listen mit Artikeln oder Erfolgsgeschichten haben sie selten
JOB_WORDS = re.compile(r"\b[mwdfx]\s*/\s*[mwdfx]|\w(:|\*|_)in\b|/-?in\b|gn\*|all genders|"
                       r"engineer|ingenieur|manager|specialist|spezialist|analyst|developer|entwickl|berater|consult|"
                       r"praktik|intern|werkstudent|student|ausbildung|azubi|trainee|techni|mechani|elektr|leiter|"
                       r"lead|head of|director|assist|referent|sachbearbeit|mitarbeit|kaufm|fachkraft|officer|"
                       r"archite|designer|scientist|expert|operator|koordinat|coordinat|administrat|planer|planner|"
                       r"buyer|einkäuf|controller|auditor|associate|representative|fahrer|driver|arzt|ärzt|pflege|"
                       r"nurse|therapeut|erzieher|lehrer|professor|doktorand|phd|postdoc|monteur|helfer|"
                       r"(?:^|\s)(senior|junior)\b|verkäuf|sales|support|teamlead|werker|bauleit|steuer|jurist", re.I)
JOBISH = re.compile(r"job|position|posting|vacanc|stelle|career|requisition|opening|search|result|hits", re.I)


# ---------------------------------------------------------------- Mitschnitt

def attach(page) -> list:
    """Antworten der Seite mitschneiden (nur Daten, keine Bilder oder Skripte)."""
    seen: list = []

    def on_response(resp):
        try:
            if len(seen) < 300 and resp.request.resource_type in ("xhr", "fetch") and resp.status == 200 \
                    and "json" in (resp.headers.get("content-type") or ""):
                seen.append(resp)
        except Exception:  # noqa: BLE001
            pass

    page.on("response", on_response)
    return seen


# ---------------------------------------------------------------- Listen in JSON finden

def _str(v) -> str:
    return v.strip() if isinstance(v, str) else ""


def _empty(v) -> bool:
    return v is None or v == "" or v == [] or v == {}


def _values(item: dict, keys, fuzzy=None, never=None):
    """Werte der passenden Felder eines Eintrags, die genau benannten zuerst."""
    low = {}
    for k, v in item.items():
        if isinstance(k, str):
            low.setdefault(k.lower(), v)
    out, used = [], set()
    for k in keys:
        if k.lower() in low and not _empty(low[k.lower()]):
            out.append((k.lower(), low[k.lower()]))
            used.add(k.lower())
    if fuzzy:
        for k, v in low.items():
            if k not in used and fuzzy.search(k) and not (never and never.search(k)) and not _empty(v):
                out.append((k, v))
    return out


def _title(item: dict) -> str:
    for _k, v in _values(item, TITLE_KEYS, TITLE_FUZZY, TITLE_NOT):
        t = _str(v)
        if 4 <= len(t) <= 200:
            return t
    return ""


def _url(item: dict, apply: bool = True) -> str:
    """Adresse der Stellenseite; Bewerbungslinks nur, wenn apply (sie führen oft direkt ins Formular)."""
    for k, v in _values(item, URL_KEYS, URL_FUZZY, URL_NOT):
        if not apply and "apply" in k:
            continue
        v = _str(v[0] if isinstance(v, list) and v else v)
        if v and not v.startswith(("mailto:", "javascript:", "data:")):
            return v
    return ""


def _ids(item: dict) -> list:
    return [(k, v) for k, v in _values(item, ID_KEYS) if isinstance(v, (str, int)) and len(str(v)) >= 3]


def _lists(obj, path=(), depth=0):
    """Alle Listen von Objekten in einer Antwort (bis Tiefe 4), mit ihrem Pfad."""
    if depth > 4:
        return
    if isinstance(obj, list):
        dicts = [x for x in obj if isinstance(x, dict)]
        if len(dicts) >= 3:
            yield path, dicts
        for i, x in enumerate(obj[:3]):
            yield from _lists(x, path + (i,), depth + 1)
    elif isinstance(obj, dict):
        for k, v in obj.items():
            yield from _lists(v, path + (k,), depth + 1)


def _flat(item: dict, depth=0) -> dict:
    """Verschachtelte Felder eine Ebene hochziehen ({"data": {"title": ..}} -> {"title": ..})."""
    out = dict(item)
    if depth < 2:
        for k, v in item.items():
            if isinstance(v, dict) and not LOC_FUZZY.search(str(k).lower()) and str(k).lower() != "address":
                for k2, v2 in _flat(v, depth + 1).items():
                    out.setdefault(k2, v2)
    return out


def _job_list(data):
    """Die Liste mit den meisten Stellen in einer Antwort: (Pfad, Einträge) oder None."""
    best = None
    for path, items in _lists(data):
        flat = [_flat(x) for x in items]
        titled = [x for x in flat if _title(x)]
        if len(titled) < max(3, 0.6 * len(flat)):
            continue
        # Filterlisten (Länder, Bereiche) haben kurze Namen; Stellentitel sind länger
        lens = sorted(len(_title(x)) for x in titled)
        if lens[len(lens) // 2] < 12:
            continue
        if sum(1 for x in titled if JOB_WORDS.search(_title(x))) < 0.25 * len(titled):
            continue  # Artikel, Geschichten, Standorte: keine Stellen
        linked = sum(1 for x in titled if _url(x) or _ids(x))
        if linked < 0.6 * len(titled):
            continue
        # Filterlisten ("Länder", "Bereiche") haben Namen, aber keine Orte und meist kurze Texte
        placed = sum(1 for x in titled if _values(x, LOC_KEYS, LOC_FUZZY, LOC_NOT))
        score = len(titled) + placed + (5 if JOBISH.search(" ".join(map(str, path))) else 0)
        if not best or score > best[0]:
            best = (score, path, flat)
    return (best[1], best[2]) if best else None


def _total(data) -> int | None:
    def walk(o, depth):
        if depth > 3:
            return None
        if isinstance(o, dict):
            for _k, v in _values(o, TOTAL_KEYS, TOTAL_FUZZY):
                if isinstance(v, dict):
                    v = v.get("value")
                if isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0:
                    return int(v)
            for v in o.values():
                r = walk(v, depth + 1)
                if r:
                    return r
        return None
    return walk(data, 0)


def _at(data, path):
    for p in path:
        try:
            data = data[p]
        except (KeyError, IndexError, TypeError):
            return None
    return data


# ---------------------------------------------------------------- Einträge zu Stellen

def _place(v) -> str:
    if isinstance(v, str):
        return v
    if isinstance(v, dict):
        for _k, x in _values(v, ("addressLocality", "city", "cityName", "town", "displayName", "name", "label",
                                 "text", "value", "location", "address")):
            p = _place(x) if isinstance(x, (dict, list)) else _str(x)
            if p:
                return p
        return ""
    if isinstance(v, list):
        return "; ".join(p for p in (_place(x) for x in v[:4]) if p)
    return ""


def _templates(dom_links: list[str], items: list[dict]) -> list[str]:
    """Adressmuster der Stellenseiten aus den Links der Seite: ein Link, der die Nummer einer Stelle enthält,
    wird zur Vorlage ("https://firma.de/jobs/{id}")."""
    out = []
    for it in items[:20]:
        for k, v in _ids(it):
            sv = str(v)
            for href in dom_links:
                if sv in href:
                    t = href.replace(sv, "{id}", 1)
                    if t not in [x[1] for x in out]:
                        out.append((k, t))
                    break
    return out


def _to_jobs(items: list[dict], base: str, company: str, dom_links: list[str], make_job, parse_date) -> dict:
    tmpl = _templates(dom_links, items)
    jobs = {}
    for it in items:
        title = _title(it)
        if not title:
            continue
        url = _url(it, apply=False)
        url = urljoin(base, url) if url else ""
        if not url:  # Vorlage aus den Links der Seite, sonst der Bewerbungslink
            ids = dict(_ids(it))
            for k, t in tmpl:
                if k.lower() in ids:
                    url = t.replace("{id}", str(ids[k.lower()]))
                    break
        if not url and (u := _url(it)):
            url = urljoin(base, u)
        if not url:
            continue
        loc = ""
        for _k, v in _values(it, LOC_KEYS, LOC_FUZZY, LOC_NOT):
            loc = _place(v)
            if loc:
                break
        posted = None
        for _k, v in _values(it, DATE_KEYS, DATE_FUZZY, DATE_NOT):
            if isinstance(v, list) and v:
                v = v[0]
            if isinstance(v, (int, float)) and v > 1e9:  # Zeitstempel in Sekunden oder Millisekunden
                v = datetime.fromtimestamp(v / 1000 if v > 1e11 else v, tz=timezone.utc).date().isoformat()
            posted = parse_date(v) if isinstance(v, str) else None
            if posted:
                break
        jobs[url.split("#")[0]] = make_job(company, title, url, loc, posted)
    return jobs


# ---------------------------------------------------------------- Blättern über die Schnittstelle

def _set_param(url: str, key: str, value) -> str:
    p = urlparse(url)
    q = [(k, v) for k, v in parse_qsl(p.query, keep_blank_values=True) if k != key] + [(key, str(value))]
    return urlunparse(p._replace(query=urlencode(q)))


def _find_key(d: dict, names, depth=0):
    """Schlüssel (Pfad) eines Zahlenfelds im Anfragekörper, auch eine Ebene tiefer."""
    low = {n.lower() for n in names}
    for k, v in d.items():
        if isinstance(k, str) and k.lower() in low and isinstance(v, (int, str)) and not isinstance(v, bool) \
                and str(v).isdigit():
            return (k,)
    if depth < 2:
        for k, v in d.items():
            if isinstance(v, dict):
                r = _find_key(v, names, depth + 1)
                if r:
                    return (k,) + r
    return None


def _put(d: dict, path, value):
    for p in path[:-1]:
        d = d[p]
    old = d[path[-1]]
    d[path[-1]] = str(value) if isinstance(old, str) else value


def _get(d: dict, path):
    for p in path:
        d = d[p]
    return int(d)


FETCH_JS = """async ({u, m, h, b}) => {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 30000);
  try {
    const r = await fetch(u, {method: m, headers: h, body: b || undefined, credentials: 'same-origin', signal: ctl.signal});
    return {status: r.status, text: await r.text()};
  } finally { clearTimeout(t); }
}"""


def _pages(page, resp, path, first: list, total: int | None):
    """Weitere Seiten derselben Abfrage holen. Gibt eine Liste weiterer Einträge zurück.
    Der Seitenzeiger steht in der Adresse (?start=10), im Anfragekörper ({"pageNumber": 1}) oder in einem
    JSON-Wert der Adresse (?data={"SearchParameters":{"FirstItem":1}})."""
    req = resp.request
    url, method = req.url, req.method
    try:
        body = json.loads(req.post_data) if req.post_data else None
    except Exception:  # noqa: BLE001
        body = None
    if req.post_data and not isinstance(body, dict):
        return []  # Formulardaten u. Ä.: nicht nachbauen
    headers = {k: v for k, v in req.headers.items()
               if k.lower() not in ("content-length", "cookie", "host", "accept-encoding", "user-agent", "referer",
                                    "origin", "connection") and not k.lower().startswith("sec-")}
    query = parse_qsl(urlparse(url).query, keep_blank_values=True)
    flat_q = {k: v for k, v in query if v.lstrip("-").isdigit()}
    json_q = {}
    for k, v in query:
        if v.startswith("{"):
            try:
                json_q[k] = json.loads(v)
            except Exception:  # noqa: BLE001
                pass

    # Zielort des Seitenzeigers: ("query", name) | ("body", pfad) | ("qjson", (param, pfad))
    where = kind = key = None
    for names, k in ((OFFSET_KEYS, "offset"), (PAGE_KEYS, "page")):
        hit = _find_key(flat_q, names)
        if hit:
            where, kind, key = "query", k, hit[0]
            break
        if isinstance(body, dict) and (hit := _find_key(body, names)):
            where, kind, key = "body", k, hit
            break
        for qk, qv in json_q.items():
            if isinstance(qv, dict) and (hit := _find_key(qv, names)):
                where, kind, key = "qjson", k, (qk, hit)
                break
        if where:
            break
    if not where:
        return []

    def doc():  # das Objekt, in dem Zeiger und Seitengröße stehen
        return body if where == "body" else json_q[key[0]] if where == "qjson" else None

    ptr = key[1] if where == "qjson" else key
    start = int(flat_q[key]) if where == "query" else _get(doc(), ptr)

    # größere Seiten, wenn die Abfrage eine Seitengröße hat (weniger Abfragen). Bei Seitennummern beginnt die
    # Zählung dann von vorn (Seite 2 mit 100 Einträgen ist nicht Seite 2 mit 25); Doppelte fallen unten heraus.
    bigger = False
    if len(first) < 100:
        if where == "query":
            sk = _find_key(flat_q, SIZE_KEYS)
            if sk:
                url, bigger = _set_param(url, sk[0], 100), True
        elif (sk := _find_key(doc(), SIZE_KEYS)):
            _put(doc(), sk, 100)
            bigger = True

    def request_for(value):
        if where == "query":
            return _set_param(url, key, value), None
        _put(doc(), ptr, value)
        if where == "body":
            return url, json.dumps(body)
        return _set_param(url, key[0], json.dumps(json_q[key[0]], separators=(",", ":"))), None

    out, seen = [], {json.dumps(x, sort_keys=True, default=str)[:300] for x in first}
    until = time.monotonic() + PAGING_SECONDS
    for n in range(1, MAX_REQUESTS + 1):
        if time.monotonic() > until or (total and len(first) + len(out) >= total) \
                or len(first) + len(out) >= MAX_JOBS:
            break
        u, data = request_for((start + len(first) + len(out)) if kind == "offset"
                              else start + n - (1 if bigger else 0))
        try:
            # im Browser selbst abfragen, wie es die Seite beim Blättern tut: gleiche Sitzung, gleiche Verbindung
            res = page.evaluate(FETCH_JS, {"u": u, "m": method, "h": headers, "b": data})
            if not res or res.get("status") != 200:
                break
            js = json.loads(res["text"])
        except Exception:  # noqa: BLE001
            break
        items = _at(js, path)
        if not isinstance(items, list):
            found = _job_list(js)
            items = found[1] if found else []
        items = [_flat(x) for x in items if isinstance(x, dict)]
        new = [x for x in items if json.dumps(x, sort_keys=True, default=str)[:300] not in seen]
        if not new:
            break
        seen |= {json.dumps(x, sort_keys=True, default=str)[:300] for x in new}
        out += new
    return out


def api_jobs(page, company: str, captured: list, dom_links: list[str], make_job, parse_date) -> dict:
    """Stellen aus den mitgeschnittenen Antworten, mit allen Folgeseiten. {} wenn keine Stellenliste dabei war."""
    best = None
    for resp in captured:
        if NOT_JOBS.search(urlparse(resp.url).path):
            continue
        try:
            data = resp.json()
        except Exception:  # noqa: BLE001
            continue
        found = _job_list(data)
        if not found:
            continue
        path, items = found
        total = _total(data)
        score = max(len(items), total or 0)
        if not best or score > best[0]:
            best = (score, resp, path, items, total)
    if not best:
        return {}
    _score, resp, path, items, total = best
    try:
        more = _pages(page, resp, path, items, total)
    except Exception:  # noqa: BLE001
        more = []
    return _to_jobs(items + more, resp.url, company, dom_links, make_job, parse_date)


# ---------------------------------------------------------------- Phenom (DHL, PwC u. a.)

PHENOM_INFO_JS = """() => { const a = window.phApp; if (!a || !a.ddo) return null;
  const e = a.ddo.eagerLoadRefineSearch || {};
  return {locale: a.locale, country: a.country, pageId: a.pageId, siteType: a.siteType || 'external',
          jobs: ((e.data || {}).jobs || [])} }"""
PHENOM_FETCH_JS = """async (b) => { const r = await fetch('/widgets', {method: 'POST',
  headers: {'content-type': 'application/json'}, body: JSON.stringify(b)});
  return r.status === 200 ? (await r.json()).refineSearch || null : null }"""
GERMANY = ["Germany", "Deutschland", "DEU", "DE"]  # je nach Seite heißt der Filterwert anders


def phenom_jobs(page, company: str, dom_links: list[str], make_job, parse_date) -> dict:
    """Phenom-Karriereseiten liefern die erste Seite fertig in der Seite (phApp.ddo) und blättern über POST /widgets
    mit ddoKey "refineSearch". Wir fragen dieselbe Schnittstelle, gefiltert auf Deutschland, 100 je Abfrage.
    {} wenn die Seite keine Phenom-Seite ist."""
    try:
        info = page.evaluate(PHENOM_INFO_JS)
    except Exception:  # noqa: BLE001
        return {}
    if not info:
        return {}

    def ask(start, countries):
        body = {"lang": info["locale"], "deviceType": "desktop", "country": info["country"],
                "pageName": "search-results", "ddoKey": "refineSearch", "sortBy": "", "subsearch": "",
                "from": start, "jobs": True, "counts": True, "all_fields": ["country"], "size": 100,
                "clearAll": False, "jdsource": "facets", "isSliderEnable": False, "pageId": info["pageId"],
                "siteType": info["siteType"], "keywords": "", "global": True,
                "selected_fields": {"country": countries} if countries else {}, "locationData": {}}
        try:
            r = page.evaluate(PHENOM_FETCH_JS, body)
        except Exception:  # noqa: BLE001
            return None, 0
        if not r:
            return None, 0
        return [_flat(x) for x in ((r.get("data") or {}).get("jobs") or []) if isinstance(x, dict)], \
            int(r.get("totalHits") or 0)

    countries = GERMANY
    items, total = ask(0, countries)
    if not items:  # Seite ohne Länderfilter (z. B. nur deutsche Stellen)
        countries = None
        items, total = ask(0, None)
    if not items:
        items, total = [_flat(x) for x in info["jobs"] if isinstance(x, dict)], len(info["jobs"])
    until = time.monotonic() + PAGING_SECONDS
    while items and len(items) < min(total, MAX_JOBS) and time.monotonic() < until:
        more, _ = ask(len(items), countries)
        if not more:
            break
        items += more
    # Stellenseite: /<Land>/<Sprache>/job/<jobSeqNo> (der Teil mit dem Titel dahinter ist nicht nötig)
    p = urlparse(page.url)
    lang = (info.get("locale") or "").split("_")[0]
    if info.get("country") and lang:
        for it in items:
            if it.get("jobSeqNo"):
                it["url"] = f"{p.scheme}://{p.netloc}/{info['country']}/{lang}/job/{it['jobSeqNo']}"
    return _to_jobs(items, page.url, company, dom_links, make_job, parse_date)


# ---------------------------------------------------------------- Blättern über Links (fertiges HTML)

LINK_PAGE_KEYS = tuple(k.lower() for k in OFFSET_KEYS + PAGE_KEYS)
LINK_SIZE_KEYS = tuple(k.lower() for k in SIZE_KEYS if k not in ("count", "max", "num"))


def _is_offset(key: str) -> bool:
    """folderOffset, jobOffset, startrow, start, from, skip …"""
    k = key.lower()
    return k in tuple(x.lower() for x in OFFSET_KEYS) or k.endswith(("offset", "startrow", "startindex"))


def link_paging(page_url: str, links: list[str]):
    """Seitenparameter aus den Links einer Stellenliste: (Name, Art, Schritt, größter Wert) oder None.
    "?pageNum=1", "?jobOffset=6", "?start=25" in Links derselben Seite."""
    base = urlparse(page_url)
    vals: dict[str, set] = {}
    for h in links:
        p = urlparse(h)
        if p.netloc != base.netloc or p.path.rstrip("/") != base.path.rstrip("/"):
            continue
        for k, v in parse_qsl(p.query):
            if (k.lower() in LINK_PAGE_KEYS or _is_offset(k) or k.lower().endswith(("page", "pagenum", "pagenumber")))\
                    and v.isdigit():
                vals.setdefault(k, set()).add(int(v))
    if not vals:
        return None
    key = max(vals, key=lambda k: len(vals[k]))
    nums = sorted(vals[key])
    kind = "offset" if _is_offset(key) else "page"
    diffs = [b - a for a, b in zip(nums, nums[1:]) if b > a]
    step = min(diffs) if diffs else (1 if kind == "page" else None)
    return key, kind, step, nums[-1]


def size_variant(page_url: str, links: list[str]) -> str | None:
    """Dieselbe Liste mit 100 Einträgen je Seite, wenn Adresse oder Links eine Seitengröße tragen."""
    for h in [page_url] + links:
        p = urlparse(h)
        for k, v in parse_qsl(p.query):
            if k.lower() in LINK_SIZE_KEYS and v.isdigit() and 0 < int(v) < 100:
                return _set_param(page_url, k, 100)
    return None


def set_param(url: str, key: str, value) -> str:
    return _set_param(url, key, value)
