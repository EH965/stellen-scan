# Stellen-Scan: Regeln für Änderungen

- Antworten an den Nutzer auf Deutsch, verständlich für Nicht-Techniker.
- Ein Leser für alle Karriereseiten (`scan/sources.py`, `scan/portal_api.py`, Ortsauflösung in `scan/saas.py` /
  `scan/ats_catalog.py`): vor und nach jeder Änderung `cd scan && python regress.py` laufen lassen und Rückschritte
  beheben, bevor committet wird. Neue Sonderfälle zuerst in `scan/regress_sites.tsv` aufnehmen.
- Sollwerte (`regress.py --update`) nur nach einem geprüften Lauf neu schreiben; eine einzelne gestörte Seite
  (Verbindung abgewiesen o. Ä.) einzeln nachlesen statt den Sollwert auf 0 zu setzen.
- Vor dem Löschen von Datenbankspalten prüfen, dass kein laufender Workflow noch alten Code nutzt.
