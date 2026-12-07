# ScanStatus

Zeigt den Fortschritt des großen Unternehmensscans nach dem Anlegen des Profils; danach den Stand des letzten Crawls.

`article.ss-card.ss-card--lg` mit Kopf (Titel `h3`, Badge rechts), Zählerzeile („Firmen gefunden“ / „Karriereseiten gelesen“), `div.ss-progress` > `div.ss-progress__bar` (Breite in %), und `ol.ss-steps`. Jeder Schritt hat `data-state="done" | "active" | "todo"`; erledigt zeigt ein Häkchen, aktiv einen Punkt, offen einen leeren Ring.

Schritte des Startscans: Profil auswerten, Firmen in der Region finden, Karriereseiten erkennen, Stellen lesen, Ergebnis zusammenstellen. Fortschrittsbalken mit `role="progressbar"` und `aria-valuenow`.
