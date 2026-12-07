# JobRow

Eine gefundene Stelle in einer Liste: Dashboard, Firmenseite und Mail nutzen dieselbe Zeile.

`div.ss-jobs` umschließt mehrere `a.ss-job`. Pro Zeile: Kachel mit den Initialen der Firma (`ss-job__logo`, kein fremdes Logo), Titel (16px 600), Metazeile mit Firma und Ort (Icon `map-pin`), rechts das Datum („vor 2 Tagen“ oder „heute“) und die Badges.

Badges aus dem Crawler: `ss-badge--new` „Neu“ für Stellen seit dem letzten Scan, `ss-badge--warning` „Grenzfall Ort“ für Orte am Rand des Umkreises. Die ganze Zeile verlinkt auf die Original-Stellenanzeige und öffnet einen neuen Tab (Icon `external-link`).

Der Konsument liefert: Firma, Titel, Ort, Datum (oder „Datum unbekannt“), URL, Status.
