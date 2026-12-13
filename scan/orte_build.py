"""Ortsliste für Deutschland bauen: aus dem Postleitzahlen-Verzeichnis von GeoNames (download.geonames.org/export/
zip/DE.zip, Lizenz CC BY 4.0, Quelle: GeoNames) die Datei orte_de.tsv machen, die orte.py liest.

    python orte_build.py pfad/zu/DE.txt

Je Ortsname die Koordinaten jeder Stelle, an der es ihn gibt (gleichnamige Orte weiter als 25 km auseinander zählen
getrennt), mit der Zahl ihrer Postleitzahlen als Maß für die Größe; dazu jede Postleitzahl mit ihren Koordinaten."""
import math
import re
import sys
from collections import defaultdict


def km(a, b):
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


# Zusätze, die in Stellenanzeigen meist fehlen: "Frankfurt am Main" -> "frankfurt", "Halle (Saale)" -> "halle"
SUFFIX = re.compile(r"\s*\(.*?\)|\s+(am|an der|an den|im|in der|in|ob der|auf|bei|v\. ?d\.|a\. ?d\.|a\. ?m\.|i\. ?d\.|"
                    r"a\.|i\.|b\.|ob)\s+.*$|,.*$|\s*/.*$", re.I)


# Das Verzeichnis enthält auch Großkunden mit eigener Postleitzahl ("BMW Bank GmbH", "Agentur für Arbeit Offenbach").
# Sie stehen nur in Zeilen ohne Genauigkeitsangabe; dort bleiben nur Namen, die nach Ort aussehen.
ORG = re.compile(r"(?-i:[A-ZÄÖÜ]{2,})|\d|[&@]|\b(gmbh|mbh|ag|kg|se|e\. ?v|co|inc|ltd|bank|sparkasse|versicherung|kasse|"
                 r"verband|verlag|stiftung|gruppe|group|holding|service|finanz|postfach|kammer|amt|ministerium|bundes|"
                 r"zentrale|deutsche|technik|systems|international|logistik|leasing|vertrieb|werke?|stadtwerke|"
                 r"krankenhaus|klinik|klinikum|fachklinik|gericht|agentur|aktion|verwaltung|staats\w*|hochschule|"
                 r"fachhochschule|universität|institut|schule|zentrum|dienst|gesellschaft|gewerbe\w*|"
                 r"informations\w*|raiffeisen\w*|volksbank|stadt|für|der|des|und)\b", re.I)


def main(path, out="orte_de.tsv"):
    rows = defaultdict(list)      # name -> [(lat, lon)]
    plz = {}
    for line in open(path, encoding="utf-8"):
        f = line.rstrip("\n").split("\t")
        if len(f) < 11 or not f[9]:
            continue
        name, pos = f[2].strip(), (float(f[9]), float(f[10]))
        if len(f) > 11 and not f[11].strip() and (ORG.search(name) or len(name.split()) > 3):
            continue
        plz.setdefault(f[1], pos)
        keys = {name.lower()}
        short = SUFFIX.sub("", name).strip().lower()
        if len(short) >= 3:
            keys.add(short)
        for k in keys:
            rows[k].append(pos)
    lines = []
    for name, pts in rows.items():
        groups = []               # [(Mittelpunkt, Zahl)]
        for p in pts:
            for g in groups:
                if km(g[0], p) <= 25:
                    g[1] += 1
                    break
            else:
                groups.append([p, 1])
        for (lat, lon), n in sorted(groups, key=lambda g: -g[1]):
            lines.append(f"{name}\t{lat:.4f}\t{lon:.4f}\t{n}")
    for code, (lat, lon) in plz.items():
        lines.append(f"{code}\t{lat:.4f}\t{lon:.4f}\t0")
    with open(out, "w", encoding="utf-8", newline="\n") as fh:
        fh.write("# Quelle: GeoNames (geonames.org), Lizenz CC BY 4.0. Erzeugt mit orte_build.py\n")
        fh.write("\n".join(sorted(lines)) + "\n")
    print(f"{len(rows)} Ortsnamen, {len(plz)} Postleitzahlen -> {out}")


if __name__ == "__main__":
    main(*sys.argv[1:])
