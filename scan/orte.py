"""Deutsche Orte ohne Online-Dienst in Koordinaten umrechnen, mit der Ortsliste orte_de.tsv (aus GeoNames, CC BY 4.0,
siehe orte_build.py). Spart die Anfragen bei Nominatim (höchstens eine pro Sekunde) für alle eindeutigen Orte; was
die Liste nicht sicher kennt, bleibt Nominatim überlassen."""
import os
import re
import threading

_lock = threading.Lock()
_names: dict[str, list[tuple[float, float, int]]] | None = None
_plz: dict[str, tuple[float, float]] = {}

# englische und andere übliche Schreibweisen großer Städte
EXONYMS = {"munich": "münchen", "muenchen": "münchen", "munchen": "münchen", "cologne": "köln", "koeln": "köln",
           "nuremberg": "nürnberg", "nuernberg": "nürnberg", "hanover": "hannover", "brunswick": "braunschweig",
           "duesseldorf": "düsseldorf", "dusseldorf": "düsseldorf", "frankfurt/main": "frankfurt",
           "frankfurt a.m.": "frankfurt", "frankfurt/m.": "frankfurt", "ffm": "frankfurt"}
# Bundesländer und Landschaften sind keine Arbeitsorte, auch wenn es gleichnamige Dörfer gibt ("Sachsen" bei Ansbach)
REGIONS = {"baden-württemberg", "bayern", "brandenburg", "hessen", "mecklenburg-vorpommern", "niedersachsen",
           "nordrhein-westfalen", "rheinland-pfalz", "saarland", "sachsen", "sachsen-anhalt", "schleswig-holstein",
           "thüringen", "franken", "schwaben", "pfalz", "allgäu", "eifel", "ruhrgebiet", "westfalen", "rheinland",
           "oberbayern", "niederbayern", "oberpfalz", "mittelfranken", "oberfranken", "unterfranken", "bodensee"}
BIG = 5          # Postleitzahlen ab denen ein Ort als größere Stadt gilt ("München-Schwabing" -> München)
CLEAR = 3        # mehrdeutiger Name: eine größere Stadt zählt, wenn sie so viel mal größer ist als der zweitgrößte Ort


def _km(a, b) -> float:
    import math
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def _fold(s: str) -> str:
    return s.replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")


# Zusätze, mit denen Anzeigen und Ortsliste denselben Ort verschieden schreiben: "Bad Homburg vor der Höhe",
# "Weiden in der Oberpfalz", "Garching b. München", "Lutherstadt Wittenberg", "St. Wendel" / "Sankt Wendel"
_TAIL = re.compile(r"\s+(?:vor der|v\. ?d\.|in der|i\. ?d\.|an der|a\. ?d\.|am|a\. ?m\.|im|bei|b\.|ob der|"
                   r"ot|ortsteil)\s+.*$")
_HEAD = re.compile(r"^(?:lutherstadt|hansestadt|universitätsstadt|kreisstadt|große kreisstadt|stadt|gemeinde)\s+(?=\S{3})")
_SANKT = re.compile(r"^(?:st\.\s*|st\s+)")
_COUNTRY = re.compile(r"^(?:de|deu|ger|germany|deutschland)(?:[\s\-–:]+)|\s+(?:de|deu)$")


_PREFIXES = {"groß", "gross", "klein", "hohen", "nieder", "ober", "unter", "sankt", "nord", "west", "mittel", "markt"}


def _norm(k: str) -> str:
    return _SANKT.sub("sankt ", k)


def _index_keys(name: str) -> set:
    keys = {name, _fold(name), _norm(name)}
    for k in list(keys):
        for short in (_TAIL.sub("", k), _HEAD.sub("", k)):
            if len(short) >= 3 and short != k:
                keys.add(short)
    return keys


def _query_keys(k: str) -> list:
    """Schreibweisen, unter denen ein Ortsschlüssel in der Liste stehen kann, die genaueste zuerst."""
    k = _COUNTRY.sub("", k).strip(" .-–")
    out = [k, _norm(k)]
    for x in list(out):
        for short in (_TAIL.sub("", x), _HEAD.sub("", x)):
            if len(short) >= 3:
                out.append(short)
    return list(dict.fromkeys(x for x in out if x))


def _load():
    global _names
    with _lock:
        if _names is not None:
            return
        names: dict[str, list] = {}
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "orte_de.tsv")
        for line in open(path, encoding="utf-8"):
            if line.startswith("#"):
                continue
            name, lat, lon, n = line.rstrip("\r\n").split("\t")
            if n == "0" and name.isdigit():
                _plz[name] = (float(lat), float(lon))
                continue
            for k in _index_keys(name):
                names.setdefault(k, []).append((float(lat), float(lon), int(n)))
        # Doppelnamen auch unter dem ersten Teil, wenn es den nicht schon gibt ("Straßlach-Dingharting" -> "straßlach")
        for k in [k for k in names if "-" in k]:
            head = k.split("-", 1)[0]
            if len(head) >= 4 and head not in names and head not in REGIONS and head not in _PREFIXES:
                names[head] = list(names[k])
        for v in names.values():
            v.sort(key=lambda g: -g[2])
        _names = names


def _umlaut_variants(k: str):
    """'munster' -> 'münster' usw.: in Anzeigen fehlen Umlaute oft."""
    for i, ch in enumerate(k):
        u = {"u": "ü", "o": "ö", "a": "ä"}.get(ch)
        if u:
            yield k[:i] + u + k[i + 1:]


def _by_name(k: str, sure: bool = True):
    groups = _names.get(k) or _names.get(_fold(k))
    if not groups or (groups[0][2] < 2 and not sure):
        return None
    for v in _umlaut_variants(k):  # "Munster" (Heide) oder Münster ohne Umlaut? Dann nicht raten.
        other = _names.get(v)
        if other and other[0][2] >= BIG and _km(other[0][:2], groups[0][:2]) > 30:
            return None
    if len(groups) == 1 or (groups[0][2] >= BIG and groups[0][2] >= CLEAR * groups[1][2]):
        return groups[0][:2]
    return None  # mehrere Orte dieses Namens, keiner klar eine größere Stadt ("Neustadt", "Bergen"): Nominatim mit seinem Wissen entscheiden lassen


def candidates(key: str) -> list[tuple[float, float]] | None:
    """Alle deutschen Orte, die ein Ortsschlüssel meinen kann: [(lat, lon), …], oder None, wenn die Ortsliste den
    Namen nicht kennt. Mit Postleitzahl nur deren Ort. Für die Frage "liegt die Stelle im Umkreis?": Liegt keiner der
    gleichnamigen Orte nahe, liegt auch die Stelle nicht nahe ("Lindenberg" gibt es fünfmal, keinmal bei München)."""
    if _names is None:
        _load()
    k = re.sub(r"\s+", " ", (key or "").strip().lower())
    m = re.match(r"^(\d{5})\b", k) or re.search(r"\b(\d{5})$", k)
    if m and m.group(1) in _plz:
        return [_plz[m.group(1)]]
    k = re.sub(r"^\d{5}\s+|\s+\d{5}$", "", k).strip(" .-")
    k = EXONYMS.get(k, k)
    if k in REGIONS or len(k) < 3:
        return None
    for v in _query_keys(k):  # "St. Wendel", "Weiden in der Oberpfalz", "DE-Berlin": wie in der Liste geschrieben
        if v != k and v not in REGIONS and not (_names.get(k) or _names.get(_fold(k))) and (_names.get(v) or _names.get(_fold(v))):
            k = v
            break
    groups = _names.get(k) or _names.get(_fold(k))
    if not groups:  # Umlaut fehlt ("munster"): beide Schreibweisen gelten
        groups = [g for v in _umlaut_variants(k) for g in (_names.get(v) or [])]
    if not groups:  # Stadtteil einer größeren Stadt: "münchen-schwabing", "berlin mitte"
        head = EXONYMS.get(re.split(r"[-\s(]", k, maxsplit=1)[0], None) or re.split(r"[-\s(]", k, maxsplit=1)[0]
        if head != k and len(head) >= 3:
            groups = [g for g in (_names.get(head) or _names.get(_fold(head)) or []) if g[2] >= BIG]
    if not groups and "-" in k:  # Doppelname, den die Liste getrennt führt ("Zeulenroda-Triebes"): nur eindeutige Orte
        head = k.split("-", 1)[0].strip()
        one = _names.get(head) or _names.get(_fold(head)) or []
        if len(head) >= 4 and head not in REGIONS and len(one) == 1:
            groups = one
    elif groups:
        groups = groups + [g for v in _umlaut_variants(k) for g in (_names.get(v) or [])]
    return [g[:2] for g in groups] or None


def lookup(key: str, sure: bool = False):
    """(lat, lon) für einen Ortsschlüssel wie saas.place_keys ihn liefert ("82110 germering", "münchen", "frankfurt
    am main"), sonst None. Dörfer mit nur einer Postleitzahl nur, wenn die Ortsangabe sicher deutsch ist (sure:
    Postleitzahl, "DE", "Deutschland"), denn kleine Orte heißen oft wie Städte im Ausland ("Philadelphia" bei
    Storkow, "Brest" bei Stade); sonst entscheidet Nominatim, das weltweit sucht."""
    if _names is None:
        _load()
    k = re.sub(r"\s+", " ", (key or "").strip().lower())
    m = re.match(r"^(\d{5})\b", k) or re.search(r"\b(\d{5})$", k)
    at_plz = _plz.get(m.group(1)) if m else None
    k = re.sub(r"^\d{5}\s+|\s+\d{5}$", "", k).strip(" .-")
    k = EXONYMS.get(k, k)
    if k in REGIONS or len(k) < 3:
        return at_plz
    for v in _query_keys(k):
        if v != k and v not in REGIONS and not (_names.get(k) or _names.get(_fold(k))) and (_names.get(v) or _names.get(_fold(v))):
            k = v
            break
    pos = _by_name(k, sure)
    if pos:
        # Postleitzahl und Ort passen nicht zusammen ("83080 Dessau-Roßlau"): der Ortsname zählt
        return at_plz if at_plz and _km(at_plz, pos) <= 30 else pos
    if at_plz:
        return at_plz
    # Stadtteil oder Zusatz: "münchen-schwabing", "berlin mitte", "hamburg (hafen)" -> nur bei größeren Städten
    head = re.split(r"[-\s(]", k, maxsplit=1)[0]
    head = EXONYMS.get(head, head)
    if head != k and len(head) >= 3:
        groups = _names.get(head) or _names.get(_fold(head))
        if groups and groups[0][2] >= BIG and (len(groups) == 1 or groups[0][2] >= CLEAR * groups[1][2]):
            return groups[0][:2]
    if sure:  # Doppelname, den die Liste getrennt führt ("Zeulenroda-Triebes"): candidates kennt nur eindeutige
        c = candidates(k)
        if c and len(c) == 1:
            return c[0]
    return None
