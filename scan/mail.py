"""HTML für die Mails an Nutzer. Oben ein dunkelblauer Kopf wie auf der Webseite (Logo, Überschrift, Scan-Streifen),
darunter die Stellen nach Firma, ein Knopf zum Dashboard und der Fuß mit Abbestell-Link.

Mail-Programme können wenig CSS. Deshalb Tabellen und Inline-Styles. Die Bilder (Logo, Scan-Animation als GIF,
Link-Symbol) liegen auf der Webseite unter /mail/ (erzeugt mit web/scripts/mail_bilder.py). Ohne Bilder bleibt alles
lesbar; Outlook zeigt vom GIF nur das erste Bild.
"""
from __future__ import annotations

import html
import os
from datetime import date

SITE = os.environ.get("SITE_URL", "https://stellen-scan.site").rstrip("/")
IMG = f"{SITE}/mail"

INK, MUTED, SUBTLE, LINE = "#0b0c0e", "#4b5058", "#6b7078", "#e6e8eb"
# Markenfarbe wie auf der Webseite: dunkles Blau mit Verlauf. Outlook kennt keine Verläufe und nimmt dann die Grundfarbe.
BRAND, BRAND_DARK = "#1f3a68", "#0a1428"
BRAND_GRADIENT = f"linear-gradient(135deg,{BRAND_DARK} 0%,#132a52 55%,{BRAND} 100%)"
HEAD = "#14264a"  # Grund des Kopfs, gleich dem Grund der Scan-Animation (web/scripts/mail_bilder.py)
FONT = 'Inter,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif'  # doppelte Anführungszeichen: style steht in einfachen

WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]
MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober",
          "November", "Dezember"]

STYLE = """
a.ss-job:hover span { text-decoration: underline !important; }
@media (max-width: 520px) {
  .ss-pad { padding-left: 20px !important; padding-right: 20px !important; }
  .ss-h1 { font-size: 24px !important; line-height: 30px !important; }
}
"""

# Füllzeichen nach dem Vorschautext: sonst hängt das Postfach den Anfang der Mail an die Vorschau an
PREHEADER_PAD = "&#847;&zwnj;&nbsp;" * 90


def _e(s) -> str:
    return html.escape(str(s or ""), quote=True)


def when_text(d: date | None) -> str:
    if not d:
        return ""  # ohne Datum in der Anzeige nichts, wann wir sie gefunden haben, zählt nicht
    return f"veröffentlicht am {d.strftime('%d.%m.%Y')}"


def today_text() -> str:
    t = date.today()
    return f"{WEEKDAYS[t.weekday()]}, {t.day}. {MONTHS[t.month - 1]}"


def _button(label: str, href: str) -> str:
    return (f"<a href='{_e(href)}' style='display:inline-block;background-color:{BRAND};background-image:{BRAND_GRADIENT};"
            f"color:#ffffff;padding:12px 20px;border-radius:8px;font-weight:600;font-size:15px;line-height:20px;"
            f"text-decoration:none'>{_e(label)}</a>")


def _company(company: str, items: list) -> str:
    rows = []
    for j, note in items:
        link = j.extra.get("link") or j.url
        meta = " · ".join(_e(x) for x in [j.location, when_text(j.posted), note] if x)
        rows.append(
            f"<tr><td style='padding:7px 0'>"
            f"<a class='ss-job' href='{_e(link)}' style='color:{INK};font-weight:600;font-size:15px;line-height:21px;"
            f"text-decoration:none'><span>{_e(j.title)}</span>&nbsp;<img src='{IMG}/extern.png' width='13' height='13' "
            f"alt='' style='display:inline-block;width:13px;height:13px;border:0;vertical-align:-1px'></a>"
            + (f"<div style='color:{SUBTLE};font-size:13px;line-height:19px'>{meta}</div>" if meta else "")
            + "</td></tr>")
    return (
        f"<tr><td style='padding:16px 0 4px;border-top:1px solid {LINE}'>"
        f"<div style='font-size:13px;line-height:18px;font-weight:700;color:{BRAND}'>{_e(company)}</div>"
        f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0'>{''.join(rows)}</table>"
        f"</td></tr>")


def mail_html(title: str, intro: str, jobs: list, footer: str, *, status: str = "Scan abgeschlossen",
              stats: list[tuple[int | str, str]] | None = None, cta: tuple[str, str] | None = None,
              upsell: tuple[str, str, str] | None = None, more: int = 0, preheader: str | None = None,
              unsubscribe: str | None = None, note: tuple[str, str] | None = None) -> str:
    """jobs: (Job, Hinweis), schon auf die gezeigten gekürzt. more: wie viele Stellen es darüber hinaus gibt (dann
    ein Hinweis aufs Dashboard). cta: (Text, Pfad) für den Knopf. upsell: (Überschrift, Text, Pfad) unter der Liste.
    note: (Überschrift, Text) als Hinweis über der Liste, z. B. bei der ersten kostenlosen Mail. preheader: Vorschau
    im Postfach unter dem Betreff. unsubscribe: Link zum Abbestellen. status und stats werden nicht mehr angezeigt
    (die Zahlen stehen im Text); sie bleiben, damit die Aufrufer gleich bleiben."""
    groups: dict[str, list] = {}
    for j, n in jobs:
        groups.setdefault(j.company or "Unbekannte Firma", []).append((j, n))
    label, path = cta or ("Alle im Dashboard ansehen", "/dashboard")

    head = (
        f"<tr><td style='padding:0;background-color:{HEAD};border-radius:14px'>"
        f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0'>"
        f"<tr><td class='ss-pad' style='padding:24px 32px 0'>"
        f"<table role='presentation' cellspacing='0' cellpadding='0' border='0'><tr>"
        f"<td style='padding:0 9px 0 0;vertical-align:middle'><a href='{SITE}'><img src='{IMG}/logo.png' width='28' "
        f"height='28' alt='' style='display:block;width:28px;height:28px;border:0'></a></td>"
        f"<td style='vertical-align:middle'><a href='{SITE}' style='color:#ffffff;font-size:17px;line-height:22px;"
        f"font-weight:700;text-decoration:none'>Stellen-Scan</a></td></tr></table>"
        f"<h1 class='ss-h1' style='margin:26px 0 0;font-size:28px;line-height:34px;font-weight:700;color:#ffffff'>"
        f"{_e(title)}</h1>"
        f"<p style='margin:10px 0 0;font-size:15px;line-height:23px;color:#c9d3e6'>{_e(intro)}</p>"
        f"<p style='margin:8px 0 0;font-size:13px;line-height:18px;color:#8fa0bf'>{today_text()}</p>"
        f"</td></tr>"
        f"<tr><td style='padding:18px 0 6px'><img src='{IMG}/scan.gif' width='536' alt='' "
        f"style='display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:0 0 14px 14px'></td></tr>"
        f"</table></td></tr>")

    box = ""
    if note:
        nhead, ntext = note
        box = (f"<tr><td class='ss-pad' style='padding:22px 32px 0'>"
               f"<div style='border:1px solid #d5deed;background:#f3f6fb;border-radius:10px;padding:14px 18px'>"
               f"<div style='font-size:15px;line-height:21px;font-weight:700;color:{INK}'>{_e(nhead)}</div>"
               f"<div style='margin-top:4px;font-size:14px;line-height:21px;color:{MUTED}'>{_e(ntext)}</div>"
               f"</div></td></tr>")

    if jobs:
        rest = (f"<p style='margin:18px 0 0;font-size:14px;line-height:21px;color:{MUTED}'>"
                f"{'Eine weitere passende Stelle' if more == 1 else f'{more} weitere passende Stellen'} findest du im "
                f"Dashboard.</p>") if more > 0 else ""
        listing = (
            f"<tr><td class='ss-pad' style='padding:22px 32px 0'>"
            f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0'>"
            f"{''.join(_company(c, items) for c, items in groups.items())}</table>"
            f"{rest}<p style='margin:20px 0 0'>{_button(label, SITE + path)}</p></td></tr>")
    else:
        listing = (
            f"<tr><td class='ss-pad' style='padding:22px 32px 0'><p style='margin:0;color:{MUTED};font-size:15px;"
            f"line-height:23px'>Gerade passt keine offene Stelle. Wir melden uns, sobald etwas Neues dazukommt.</p>"
            f"<p style='margin:18px 0 0'>{_button(label, SITE + path)}</p></td></tr>")

    extra = ""
    if upsell:
        uhead, text, link = upsell
        extra = (
            f"<tr><td class='ss-pad' style='padding:26px 32px 0'>"
            f"<div style='border:1px solid #d5deed;background:#f3f6fb;border-radius:10px;padding:16px 18px'>"
            f"<div style='font-size:15px;line-height:21px;font-weight:700;color:{INK}'>{_e(uhead)}</div>"
            f"<div style='margin-top:4px;font-size:14px;line-height:21px;color:{MUTED}'>{_e(text)}</div>"
            f"<div style='margin-top:10px'><a href='{_e(SITE + link)}' style='color:{BRAND};font-weight:600;"
            f"font-size:14px'>Abo ansehen &rarr;</a></div></div></td></tr>")

    links = [(f"{SITE}/dashboard/abo", "Häufigkeit ändern"), (f"{SITE}/dashboard/profil", "Suchprofil bearbeiten")]
    if unsubscribe:
        links.append((unsubscribe, "Mails abbestellen"))
    links += [(f"{SITE}/impressum", "Impressum"), (f"{SITE}/datenschutz", "Datenschutz")]
    pre = _e(preheader or intro)[:180]

    return (
        "<!DOCTYPE html><html lang='de'><head><meta charset='utf-8'>"
        "<meta name='viewport' content='width=device-width,initial-scale=1'>"
        "<meta name='color-scheme' content='light'><meta name='supported-color-schemes' content='light'>"
        f"<title>{_e(title)}</title><style>{STYLE}</style></head>"
        f"<body style='margin:0;padding:0;background:#ffffff;font-family:{FONT};-webkit-font-smoothing:antialiased'>"
        f"<div style='display:none;max-height:0;overflow:hidden;opacity:0;color:transparent'>{pre}{PREHEADER_PAD}</div>"
        f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0'>"
        f"<tr><td align='center' style='padding:12px 8px'>"
        f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0' style='max-width:600px'>"
        f"{head}{box}{listing}{extra}"
        f"<tr><td class='ss-pad' style='padding:32px 32px 28px'>"
        f"<div style='border-top:1px solid {LINE};padding-top:16px;font-size:12px;line-height:19px;color:{SUBTLE}'>"
        f"{_e(footer)}<br>"
        + " &nbsp;·&nbsp; ".join(f"<a href='{_e(h)}' style='color:{SUBTLE}'>{_e(t)}</a>" for h, t in links)
        + "</div></td></tr></table></td></tr></table></body></html>")
