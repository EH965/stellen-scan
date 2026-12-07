# Header

Die Kopfleiste jeder Seite: Logo links, Navigation und Konto rechts, 72px hoch, weiß mit Haarlinie unten.

Ausgeloggt: Links „Preise“, „So funktioniert es“, „FAQ“, dann „Login“ und `ss-btn--primary ss-btn--sm` „Kostenlos testen“. Eingeloggt: „Dashboard“ als `ss-iconbtn` mit Icon `layout-dashboard`, daneben das Profilmenü (`user-round` + `chevron-down`) mit `ss-menu`: Profil, Abo & Zahlung, Benachrichtigungen, Trennlinie, Abmelden.

Aktiver Link: `aria-current="page"` (wird `ink` und 600). Unter 768px: Links ausblenden, Burger-Button (`menu`/`x`) öffnet eine Liste unter dem Header. Menüs schließen mit Esc und Klick außerhalb.
