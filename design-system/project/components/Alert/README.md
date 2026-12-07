# Alert

Ein Hinweis-Band oben im Dashboard oder über einem Formular; sagt, was passiert ist und was zu tun ist.

`div.ss-alert` + Variante (`--warning`, `--danger`, `--positive`; ohne Variante: neutral auf `surface-muted`). Inhalt: Lucide-Icon (`info`, `triangle-alert`, `circle-alert`, `circle-check`), `p.ss-alert__title` fett, `p.ss-alert__text`, optional ein Button `ss-btn--secondary ss-btn--sm` rechts.

- Do: „3 Karriereseiten konnten nicht gelesen werden. Wir versuchen es beim nächsten Scan erneut.“
- Don't: Mehr als ein Alert gleichzeitig; Fehler nur rot ohne Text.
