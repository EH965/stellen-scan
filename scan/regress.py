"""Regressionstest der Leser: liest die Seiten aus regress_sites.tsv und vergleicht mit regress_baseline.json.

    python regress.py               alle Seiten lesen und vergleichen (Exit-Code 1 bei Rückschritt)
    python regress.py Siemens SAP   nur diese Seiten
    python regress.py --update      Sollwerte neu schreiben (nur nach geprüftem Lauf!)

Vor jeder Änderung an sources.py / portal_api.py / der Ortsauflösung laufen lassen, danach erneut. Rückschritt heißt:
deutlich weniger Stellen, deutlich weniger Stellen mit Ort, oder eine Seite liefert nichts mehr. Echte Seiten ändern
sich auch von selbst (Stellen kommen und gehen): eine Abweichung ist ein Hinweis, den man an der Seite prüft, kein
Beweis. Deshalb die Grenzen großzügig (siehe DROP, PLACE_DROP) und die Titel zur Sichtprüfung in der Ausgabe.
"""
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.stdout.reconfigure(errors="replace")  # Windows-Konsole: Ortsnamen wie "Győr" nicht zum Absturz werden lassen

HERE = os.path.dirname(os.path.abspath(__file__))
SITES = os.path.join(HERE, "regress_sites.tsv")
BASELINE = os.path.join(HERE, "regress_baseline.json")
DROP = 0.75        # weniger als 75 % der Sollstellen: Rückschritt
PLACE_DROP = 0.15  # Anteil mit Ort 15 Prozentpunkte unter Soll: Rückschritt
JUMP = 1.6         # mehr als 160 %: prüfen (z. B. Nicht-Stellen mitgezählt), kein Fehler


def sites(only: list[str]) -> list[tuple[str, str]]:
    out = []
    for line in open(SITES, encoding="utf-8"):
        if line.strip() and not line.startswith("#"):
            name, url = line.rstrip("\n").split("\t")[:2]
            if not only or name in only:
                out.append((name, url))
    return out


def read(site):
    import sources as S
    name, url = site
    t0 = time.time()
    try:
        jobs, kind, errors = S.fetch_company_isolated(name, url, timeout=300)
    except Exception as ex:  # noqa: BLE001
        jobs, kind, errors = [], "", [f"Fehler: {ex}"]
    return name, url, jobs, kind, errors, time.time() - t0


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    update = "--update" in sys.argv
    todo = sites(args)
    with ThreadPoolExecutor(4) as ex:
        results = list(ex.map(read, todo))
    places = None
    try:  # Orte wie im Abruf auflösen (Ortsspeicher aus der Datenbank), sonst nur "Ort angegeben"
        import saas
        places = saas.german_places(saas.db(), budget=400)
        saas.place_pages(places, {url: (jobs, kind, errs) for _n, url, jobs, kind, errs, _t in results})
    except Exception as ex:  # noqa: BLE001
        print(f"(Orte ohne Datenbank: {ex})")
    base = json.load(open(BASELINE, encoding="utf-8")) if os.path.exists(BASELINE) else {}
    new, bad, check = dict(base), [], []
    print(f"{'Seite':22} {'Stellen':>8} {'Soll':>6} {'mit Ort':>8} {'Soll':>6}  Art")
    for name, url, jobs, kind, errors, secs in results:
        n = len(jobs)
        placed = sum(1 for j in jobs if j.extra.get("lat") is not None) if places else sum(1 for j in jobs if j.location)
        share = placed / n if n else 0.0
        b = base.get(name) or {}
        bn, bshare = b.get("jobs"), b.get("place_share")
        flag = ""
        if bn is not None:
            if (bn > 0 and n == 0) or (bn >= 8 and n < bn * DROP):
                flag = "RÜCKSCHRITT Stellen"
            elif bshare is not None and bn >= 8 and share < bshare - PLACE_DROP:
                flag = "RÜCKSCHRITT Orte"
            elif bn >= 5 and n > bn * JUMP:
                flag = "prüfen: viel mehr"
        (bad if flag.startswith("RÜCK") else check if flag else []).append(name)
        print(f"{name[:22]:22} {n:8} {'' if bn is None else bn:>6} {share:8.0%} "
              f"{'' if bshare is None else format(bshare, '.0%'):>6}  {kind} {secs:.0f}s {flag}")
        for j in jobs[:2]:
            print(f"{'':6}{j.title[:55]} | {j.location[:30]}")
        errs = [e for e in errors if not e.startswith("INFO")]
        if errs:
            print(f"{'':6}Fehler: {errs[0][:120]}")
        new[name] = {"jobs": n, "place_share": round(share, 3), "kind": kind, "date": time.strftime("%Y-%m-%d")}
    print(f"\n{len(results)} Seiten, Rückschritte: {', '.join(bad) or 'keine'}; prüfen: {', '.join(check) or 'nichts'}")
    if update:
        json.dump(new, open(BASELINE, "w", encoding="utf-8"), ensure_ascii=False, indent=1, sort_keys=True)
        print(f"Sollwerte geschrieben: {BASELINE}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
