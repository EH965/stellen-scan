"""HTML für die Mails an Nutzer: schlicht, wie eine gut gesetzte Textmail. Überschrift, ein Satz, darunter die
Stellen nach Firma und ein Knopf zum Dashboard.

Mail-Programme können wenig CSS. Deshalb Tabellen und Inline-Styles, keine Bilder, keine Animationen.
"""
from __future__ import annotations

import html
import os
from datetime import date

SITE = os.environ.get("SITE_URL", "https://stellen-scan.site").rstrip("/")

INK, MUTED, SUBTLE, LINE = "#0b0c0e", "#4b5058", "#6b7078", "#e6e8eb"
# Markenfarbe wie auf der Webseite: dunkles Blau mit Verlauf. Outlook kennt keine Verläufe und nimmt dann BRAND.
BRAND, BRAND_DARK = "#1f3a68", "#0a1428"
BRAND_GRADIENT = f"linear-gradient(135deg,{BRAND_DARK} 0%,#132a52 55%,{BRAND} 100%)"
FONT = 'Inter,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif'  # doppelte Anführungszeichen: style steht in einfachen

WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]
MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober",
          "November", "Dezember"]

STYLE = """
a.ss-job:hover { text-decoration: underline !important; }
@media (max-width: 520px) { .ss-pad { padding-left: 20px !important; padding-right: 20px !important; } }
"""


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
            f"color:#ffffff;padding:11px 18px;"
            f"border-radius:8px;font-weight:600;font-size:15px;line-height:20px;text-decoration:none'>{_e(label)}</a>")


def _company(company: str, items: list) -> str:
    rows = []
    for j, note in items:
        link = j.extra.get("link") or j.url
        meta = " · ".join(_e(x) for x in [j.location, when_text(j.posted), note] if x)
        rows.append(
            f"<tr><td style='padding:8px 0'>"
            f"<a class='ss-job' href='{_e(link)}' style='color:{INK};font-weight:600;font-size:15px;line-height:21px;"
            f"text-decoration:none'>{_e(j.title)}</a>"
            + (f"<div style='color:{SUBTLE};font-size:13px;line-height:19px'>{meta}</div>" if meta else "")
            + "</td></tr>")
    return (
        f"<tr><td style='padding:18px 0 2px;border-top:1px solid {LINE}'>"
        f"<div style='font-size:13px;line-height:18px;font-weight:700;color:{BRAND}'>{_e(company)}</div>"
        f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0'>{''.join(rows)}</table>"
        f"</td></tr>")


def mail_html(title: str, intro: str, jobs: list, footer: str, *, status: str = "Scan abgeschlossen",
              stats: list[tuple[int | str, str]] | None = None, cta: tuple[str, str] | None = None,
              upsell: tuple[str, str, str] | None = None) -> str:
    """jobs: (Job, Hinweis). cta: (Text, Pfad) für den Knopf. upsell: (Überschrift, Text, Pfad) für einen Hinweis
    unter der Liste, z. B. Abo nach dem Startscan. status und stats gehörten zur früheren Scan-Karte und werden
    nicht mehr angezeigt (die Zahlen stehen im Einleitungssatz); sie bleiben, damit die Aufrufer gleich bleiben."""
    groups: dict[str, list] = {}
    for j, note in jobs:
        groups.setdefault(j.company or "Unbekannte Firma", []).append((j, note))
    label, path = cta or ("Alle im Dashboard ansehen", "/dashboard")

    head = (
        f"<tr><td style='padding:0'><div style='height:4px;line-height:4px;font-size:0;border-radius:4px;"
        f"background-color:{BRAND};background-image:{BRAND_GRADIENT}'>&nbsp;</div></td></tr>"
        f"<tr><td class='ss-pad' style='padding:24px 32px 0'>"
        f"<div style='font-size:13px;line-height:18px;color:{SUBTLE}'>"
        f"<a href='{SITE}' style='color:{BRAND};font-weight:700;text-decoration:none'>Stellen-Scan</a>"
        f" &nbsp;·&nbsp; {today_text()}</div>"
        f"<h1 style='margin:18px 0 0;font-size:22px;line-height:29px;font-weight:700;color:{INK}'>{_e(title)}</h1>"
        f"<p style='margin:8px 0 0;font-size:15px;line-height:23px;color:{MUTED}'>{_e(intro)}</p>"
        "</td></tr>")

    if jobs:
        listing = (
            f"<tr><td class='ss-pad' style='padding:22px 32px 0'>"
            f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0'>"
            f"{''.join(_company(c, items) for c, items in groups.items())}</table>"
            f"<p style='margin:22px 0 0'>{_button(label, SITE + path)}</p></td></tr>")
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
            f"font-size:14px'>Abo wählen &rarr;</a></div></div></td></tr>")

    return (
        "<!DOCTYPE html><html lang='de'><head><meta charset='utf-8'>"
        "<meta name='viewport' content='width=device-width,initial-scale=1'>"
        "<meta name='color-scheme' content='light'><meta name='supported-color-schemes' content='light'>"
        f"<title>{_e(title)}</title><style>{STYLE}</style></head>"
        f"<body style='margin:0;padding:0;background:#ffffff;font-family:{FONT};-webkit-font-smoothing:antialiased'>"
        f"<div style='display:none;max-height:0;overflow:hidden;opacity:0;color:transparent'>{_e(intro)[:180]}</div>"
        f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0'>"
        f"<tr><td align='center' style='padding:8px'>"
        f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0' style='max-width:600px'>"
        f"{head}{listing}{extra}"
        f"<tr><td class='ss-pad' style='padding:32px 32px 28px'>"
        f"<div style='border-top:1px solid {LINE};padding-top:16px;font-size:12px;line-height:19px;color:{SUBTLE}'>"
        f"{_e(footer)}<br>"
        f"<a href='{SITE}/dashboard/abo' style='color:{SUBTLE}'>Häufigkeit ändern</a> &nbsp;·&nbsp; "
        f"<a href='{SITE}/dashboard/profil' style='color:{SUBTLE}'>Suchprofil bearbeiten</a> &nbsp;·&nbsp; "
        f"<a href='{SITE}/impressum' style='color:{SUBTLE}'>Impressum</a> &nbsp;·&nbsp; "
        f"<a href='{SITE}/datenschutz' style='color:{SUBTLE}'>Datenschutz</a></div></td></tr>"
        "</table></td></tr></table></body></html>")
