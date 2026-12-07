"""HTML für die Mails an Nutzer: schwarze Scan-Karte oben, darunter die Stellen nach Firma.

Mail-Programme können wenig CSS. Deshalb Tabellen und Inline-Styles; die Animationen (Scan-Linie, pulsierende
Treffer, Statuspunkt) stehen in einem <style>-Block und sind reine Zugabe: Apple Mail und iOS zeigen sie,
Gmail und Outlook zeigen dasselbe Bild ohne Bewegung.
"""
from __future__ import annotations

import html
import os
import re
from datetime import date

SITE = os.environ.get("SITE_URL", "https://stellen-scan.de").rstrip("/")

INK, MUTED, SUBTLE, LINE = "#0b0c0e", "#4b5058", "#646a73", "#e3e5e8"
BLACK, DOT, SILVER, INV_MUTED = "#0b0c0e", "#3a3f46", "#c9ced4", "#a3a9b1"
FONT = 'Inter,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif'  # doppelte Anführungszeichen: style steht in einfachen

LEGAL_FORMS = {"gmbh", "ag", "se", "kg", "co", "ug", "mbh", "ohg", "gbr", "e.v.", "ev", "inc", "ltd", "llc", "kgaa",
               "&", "und", "der", "die", "das", "the", "haftungsbeschränkt", "(haftungsbeschränkt)"}

WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]
MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober",
          "November", "Dezember"]

STYLE = f"""
@keyframes sweep {{ 0% {{ background-position: -120px 0; }} 70%, 100% {{ background-position: 640px 0; }} }}
@keyframes hit {{ 0%, 100% {{ opacity: .45; }} 50% {{ opacity: 1; }} }}
@keyframes ping {{ 0% {{ box-shadow: 0 0 0 0 rgba(201,206,212,.7); }} 80%, 100% {{ box-shadow: 0 0 0 7px rgba(201,206,212,0); }} }}
.ss-grid {{ animation: sweep 4.5s ease-in-out infinite; }}
.ss-hit {{ animation: hit 2.6s ease-in-out infinite; }}
.ss-ping {{ animation: ping 1.8s ease-out infinite; }}
a.ss-job:hover {{ text-decoration: underline !important; }}
@media (prefers-reduced-motion: reduce) {{ .ss-grid, .ss-hit, .ss-ping {{ animation: none; }} }}
@media (max-width: 520px) {{
  .ss-pad {{ padding-left: 20px !important; padding-right: 20px !important; }}
  .ss-title {{ font-size: 26px !important; line-height: 32px !important; }}
  .ss-stat div:first-child {{ font-size: 24px !important; line-height: 28px !important; }}
}}
"""


def _e(s) -> str:
    return html.escape(str(s or ""), quote=True)


def monogram(name: str) -> str:
    """Zwei Buchstaben für das Firmenzeichen, ohne Rechtsform: "Muster Aerospace GmbH" -> "MA"."""
    words = [w for w in re.split(r"[\s\-/]+", name or "") if w and w.lower() not in LEGAL_FORMS]
    letters = [w[0] for w in words if w[0].isalnum()]
    return ("".join(letters[:2]) or "?").upper()


def when_text(d: date | None) -> str:
    if not d:
        return ""  # ohne Datum in der Anzeige nichts, wann wir sie gefunden haben, zählt nicht
    return f"veröffentlicht am {d.strftime('%d.%m.%Y')}"


def today_text() -> str:
    t = date.today()
    return f"{WEEKDAYS[t.weekday()]}, {t.day}. {MONTHS[t.month - 1]}"


def _button(label: str, href: str, inverse: bool = False) -> str:
    bg, fg = ("#ffffff", INK) if inverse else (INK, "#ffffff")
    return (f"<a href='{_e(href)}' style='display:inline-block;background:{bg};color:{fg};padding:13px 22px;"
            f"border-radius:8px;font-weight:600;font-size:15px;line-height:20px;text-decoration:none'>{_e(label)}"
            f"&nbsp;&rarr;</a>")


def _grid(hits: int) -> str:
    """Punkteraster wie auf der Startseite: jeder Punkt eine geprüfte Firma, Treffer groß und silbern."""
    cols, rows = 24, 4
    spots = set()
    for k in range(min(max(hits, 6), 14)):
        spots.add(((k * 7 + 3) % cols, (k * 3 + 1) % rows))
    cells = []
    for r in range(rows):
        tds = []
        for c in range(cols):
            if (c, r) in spots:
                dot = (f"<span class='ss-hit' style='display:inline-block;width:7px;height:7px;border-radius:7px;"
                       f"background:{SILVER};box-shadow:0 0 0 3px rgba(201,206,212,.18);animation-delay:{(c * 230) % 2600}ms'></span>")
            else:
                dot = f"<span style='display:inline-block;width:3px;height:3px;border-radius:3px;background:{DOT}'></span>"
            tds.append(f"<td width='20' height='18' align='center' valign='middle' style='line-height:0;font-size:0'>{dot}</td>")
        cells.append(f"<tr>{''.join(tds)}</tr>")
    # Scan-Linie: ein heller Streifen als Hintergrundverlauf, der in Apple Mail über das Raster wandert
    sweep = ("background-color:" + BLACK + ";background-image:linear-gradient(90deg,rgba(201,206,212,0) 0,"
             "rgba(201,206,212,.07) 75%,rgba(255,255,255,.35) 96%,rgba(255,255,255,0) 100%);background-size:120px 100%;"
             "background-repeat:no-repeat;background-position:58% 0")
    return (f"<table role='presentation' class='ss-grid' cellspacing='0' cellpadding='0' border='0' "
            f"style='{sweep};border-collapse:collapse'>{''.join(cells)}</table>")


def _stats(stats: list[tuple[int | str, str]]) -> str:
    if not stats:
        return ""
    w = int(100 / len(stats))
    tds = "".join(
        f"<td class='ss-stat' width='{w}%' valign='top' style='padding:0 12px 0 0'>"
        f"<div style='font-size:30px;line-height:34px;font-weight:700;color:#ffffff;letter-spacing:-.02em'>{_e(n)}</div>"
        f"<div style='margin-top:4px;font-size:13px;line-height:18px;color:{INV_MUTED}'>{_e(label)}</div></td>"
        for n, label in stats)
    return (f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0' "
            f"style='margin-top:26px;border-top:1px solid #24282d;padding-top:22px'><tr>{tds}</tr></table>")


def _company(company: str, items: list) -> str:
    rows = []
    for i, (j, note) in enumerate(items):
        badge = (f"<span style='display:inline-block;margin-top:8px;padding:3px 10px;border-radius:999px;"
                 f"background:#f1f2f4;color:{MUTED};font-size:12px;line-height:16px;font-weight:600'>{_e(note)}</span>"
                 if note else "")
        meta = " &nbsp;·&nbsp; ".join(x for x in [_e(j.location) if j.location else "", when_text(j.posted)] if x)
        rows.append(
            f"<tr><td style='padding:16px 18px;{'border-top:1px solid ' + LINE + ';' if i else ''}'>"
            f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0'><tr>"
            f"<td valign='top'><a class='ss-job' href='{_e(j.extra.get('link') or j.url)}' style='color:{INK};font-weight:600;font-size:16px;"
            f"line-height:22px;text-decoration:none'>{_e(j.title)}</a>"
            f"<div style='margin-top:3px;color:{SUBTLE};font-size:14px;line-height:20px'>{meta}</div>{badge}</td>"
            f"<td width='70' align='right' valign='top' style='padding-left:12px'>"
            f"<a href='{_e(j.extra.get('link') or j.url)}' style='color:{INK};font-size:14px;line-height:22px;font-weight:600;"
            f"text-decoration:none;white-space:nowrap'>Ansehen&nbsp;&rarr;</a></td></tr></table></td></tr>")
    count = f"{len(items)} Stelle" if len(items) == 1 else f"{len(items)} Stellen"
    return (
        f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0' style='margin-top:14px;"
        f"border:1px solid {LINE};border-radius:10px;border-collapse:separate'>"
        f"<tr><td style='padding:14px 18px;background:#f7f8f9;border-bottom:1px solid {LINE};border-radius:10px 10px 0 0'>"
        f"<table role='presentation' cellspacing='0' cellpadding='0' border='0'><tr>"
        f"<td width='36' valign='middle'><div style='width:36px;height:36px;border-radius:8px;background:{INK};color:#ffffff;"
        f"font-size:13px;font-weight:700;line-height:36px;text-align:center;letter-spacing:.02em'>{_e(monogram(company))}</div></td>"
        f"<td valign='middle' style='padding-left:12px'><div style='font-size:15px;line-height:20px;font-weight:700;"
        f"color:{INK}'>{_e(company)}</div><div style='font-size:13px;line-height:18px;color:{SUBTLE}'>{count}</div></td>"
        f"</tr></table></td></tr>{''.join(rows)}</table>")


def mail_html(title: str, intro: str, jobs: list, footer: str, *, status: str = "Scan abgeschlossen",
              stats: list[tuple[int | str, str]] | None = None, cta: tuple[str, str] | None = None,
              upsell: tuple[str, str, str] | None = None) -> str:
    """jobs: (Job, Hinweis). stats: (Zahl, Beschriftung) für die Scan-Karte. cta: (Text, Pfad) für den Hauptknopf.
    upsell: (Überschrift, Text, Pfad) für einen zweiten schwarzen Kasten unter der Liste, z. B. Abo nach dem Startscan."""
    groups: dict[str, list] = {}
    for j, note in jobs:
        groups.setdefault(j.company or "Unbekannte Firma", []).append((j, note))
    label, path = cta or ("Alle im Dashboard ansehen", "/dashboard")
    preheader = _e(intro)[:180]

    hero = (
        f"<tr><td class='ss-pad' style='padding:0 24px'>"
        f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0' style='background:{BLACK};"
        f"border:1px solid #2f343a;border-radius:14px;border-collapse:separate'>"
        f"<tr><td class='ss-pad' style='padding:28px 28px 26px'>"
        f"<table role='presentation' cellspacing='0' cellpadding='0' border='0'><tr>"
        f"<td valign='middle' style='padding-right:10px;line-height:0'><span class='ss-ping' style='display:inline-block;"
        f"width:9px;height:9px;border-radius:9px;background:#ffffff;box-shadow:0 0 0 3px rgba(201,206,212,.25)'></span></td>"
        f"<td valign='middle' style='font-size:13px;line-height:18px;font-weight:600;color:{SILVER}'>{_e(status)}"
        f" &nbsp;·&nbsp; {today_text()}</td></tr></table>"
        f"<h1 class='ss-title' style='margin:16px 0 0;font-size:32px;line-height:38px;font-weight:700;color:#ffffff;"
        f"letter-spacing:-.02em'>{_e(title)}</h1>"
        f"<p style='margin:10px 0 0;font-size:16px;line-height:24px;color:{INV_MUTED}'>{_e(intro)}</p>"
        f"<div class='ss-gridwrap' style='margin-top:24px;max-width:100%;overflow:hidden'>{_grid(len(jobs))}</div>"
        f"{_stats(stats or [])}"
        f"</td></tr></table></td></tr>")

    body = "".join(_company(c, items) for c, items in groups.items())
    listing = (
        f"<tr><td class='ss-pad' style='padding:28px 24px 4px'>"
        f"<p style='margin:0;font-size:12px;line-height:16px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;"
        f"color:{SUBTLE}'>Passend zu deinem Profil</p>{body}"
        f"<p style='margin:28px 0 0'>{_button(label, SITE + path)}</p></td></tr>") if jobs else (
        f"<tr><td class='ss-pad' style='padding:28px 24px 4px'><p style='margin:0;color:{MUTED};font-size:15px;"
        f"line-height:22px'>Gerade passt keine offene Stelle. Wir melden uns, sobald etwas Neues dazukommt.</p>"
        f"<p style='margin:20px 0 0'>{_button(label, SITE + path)}</p></td></tr>")

    extra = ""
    if upsell:
        head, text, link = upsell
        extra = (
            f"<tr><td class='ss-pad' style='padding:24px 24px 0'>"
            f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0' style='background:{BLACK};"
            f"border-radius:12px;border-collapse:separate'><tr><td style='padding:22px 24px'>"
            f"<div style='font-size:17px;line-height:24px;font-weight:700;color:#ffffff'>{_e(head)}</div>"
            f"<div style='margin-top:6px;font-size:14px;line-height:21px;color:{INV_MUTED}'>{_e(text)}</div>"
            f"<div style='margin-top:16px'>{_button('Abo wählen', SITE + link, inverse=True)}</div>"
            f"</td></tr></table></td></tr>")

    return (
        "<!DOCTYPE html><html lang='de'><head><meta charset='utf-8'>"
        "<meta name='viewport' content='width=device-width,initial-scale=1'>"
        "<meta name='color-scheme' content='light'><meta name='supported-color-schemes' content='light'>"
        f"<title>{_e(title)}</title><style>{STYLE}</style></head>"
        f"<body style='margin:0;padding:0;background:#f4f5f6;font-family:{FONT};-webkit-font-smoothing:antialiased'>"
        f"<div style='display:none;max-height:0;overflow:hidden;opacity:0;color:transparent'>{preheader}</div>"
        f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0' style='background:#f4f5f6'>"
        f"<tr><td align='center' style='padding:28px 12px'>"
        f"<table role='presentation' width='100%' cellspacing='0' cellpadding='0' border='0' style='max-width:600px;"
        f"background:#ffffff;border:1px solid {LINE};border-radius:16px;border-collapse:separate'>"
        # Kopf mit Wortmarke
        f"<tr><td class='ss-pad' style='padding:22px 24px 18px'>"
        f"<table role='presentation' cellspacing='0' cellpadding='0' border='0'><tr>"
        f"<td valign='middle'><div style='width:30px;height:30px;border-radius:8px;background:{INK};text-align:center;"
        f"line-height:30px'><span style='display:inline-block;width:10px;height:10px;border:2px solid #ffffff;"
        f"border-radius:10px;vertical-align:middle'></span></div></td>"
        f"<td valign='middle' style='padding-left:10px;font-size:17px;line-height:22px;font-weight:700;color:{INK}'>"
        f"<a href='{SITE}' style='color:{INK};text-decoration:none'>Stellen-Scan</a></td></tr></table></td></tr>"
        f"{hero}{listing}{extra}"
        # Fuß
        f"<tr><td class='ss-pad' style='padding:28px 24px 26px'>"
        f"<div style='border-top:1px solid {LINE};padding-top:20px;font-size:12px;line-height:19px;color:{SUBTLE}'>"
        f"{_e(footer)}<br>"
        f"<a href='{SITE}/dashboard/abo' style='color:{MUTED}'>Häufigkeit ändern</a> &nbsp;·&nbsp; "
        f"<a href='{SITE}/dashboard/profil' style='color:{MUTED}'>Suchprofil bearbeiten</a> &nbsp;·&nbsp; "
        f"<a href='{SITE}/impressum' style='color:{MUTED}'>Impressum</a> &nbsp;·&nbsp; "
        f"<a href='{SITE}/datenschutz' style='color:{MUTED}'>Datenschutz</a></div></td></tr>"
        "</table></td></tr></table></body></html>")
