"""Bilder für die Mails (liegen unter web/public/mail/, werden von stellen-scan.site geladen):
  logo.png    Zeichen von Stellen-Scan (Lupe im Scan-Rahmen) in Weiß, für den dunkelblauen Mail-Kopf
  dots.png    Punkteraster als Hintergrund des Mail-Kopfs (wie die Dashboard-Karten), einzelne Punkte dicker
  extern.png  Symbol "öffnet woanders" (Kästchen mit Pfeil) neben Stellentiteln
Alle in doppelter Größe gezeichnet (scharf auf hochauflösenden Bildschirmen). Neu erzeugen:
  python web/scripts/mail_bilder.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "public" / "mail"
NAVY = (20, 38, 74)          # #14264a, Grund des Mail-Kopfs (HEAD in scan/mail.py)
DOT = (62, 82, 120)
HIT = (104, 124, 164)
SILVER = (201, 206, 212)
BRAND = (31, 58, 104)        # #1f3a68


def logo(px=96):
    """BrandMark (viewBox 24) in Weiß auf transparentem Grund, 4-fach gezeichnet und verkleinert (glatte Kanten)."""
    s = px * 4 / 24
    im = Image.new("RGBA", (px * 4, px * 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    w = round(2 * s)
    white = (255, 255, 255, 255)
    def p(x, y): return (x * s, y * s)
    def arc(cx, cy, start):  # Ecke mit Radius 2
        d.arc([p(cx - 2, cy - 2), p(cx + 2, cy + 2)], start, start + 90, fill=white, width=w)
    for (x1, y1, x2, y2) in [(3, 5, 3, 7), (5, 3, 7, 3), (17, 3, 19, 3), (21, 5, 21, 7), (21, 17, 21, 19), (17, 21, 19, 21),
                             (5, 21, 7, 21), (3, 17, 3, 19)]:
        d.line([p(x1, y1), p(x2, y2)], fill=white, width=w)
    arc(5, 5, 180); arc(19, 5, 270); arc(19, 19, 0); arc(5, 19, 90)
    for (x, y) in [(3, 7), (7, 3), (17, 3), (21, 7), (21, 17), (17, 21), (7, 21), (3, 17)]:  # runde Enden
        d.ellipse([p(x - 1, y - 1), p(x + 1, y + 1)], fill=white)
    d.ellipse([p(9, 9), p(15, 15)], outline=white, width=w)
    d.line([p(14.1, 14.1), p(16, 16)], fill=white, width=w)
    d.ellipse([p(15, 15), p(17, 17)], fill=white)
    im.resize((px, px), Image.LANCZOS).save(OUT / "logo.png", optimize=True)


def dots(cols=13, rows=7, gap=24, scale=2):
    """Kachel für den Hintergrund des Mail-Kopfs: Punkteraster wie auf der Webseite (ScanField), einzelne Punkte
    dicker und heller. Doppelte Größe; die Mail zeigt sie mit background-size in halber Größe (312 x 168)."""
    w, h = cols * gap * scale, rows * gap * scale
    big = Image.new("RGB", (w * 2, h * 2), NAVY)  # nochmals doppelt gezeichnet und verkleinert: runde Kanten
    d = ImageDraw.Draw(big)
    k = 2 * scale
    for c in range(cols):
        for r in range(rows):
            x, y = (c + 0.5) * gap * k, (r + 0.5) * gap * k
            hit = (c * 7 + r) % 11 == 3
            rad, col = (3.2 * k, HIT) if hit else (1.3 * k, DOT)
            d.ellipse([x - rad, y - rad, x + rad, y + rad], fill=col)
    big.resize((w, h), Image.LANCZOS).save(OUT / "dots.png", optimize=True)


def extern(px=28):
    """Kästchen mit Pfeil nach rechts oben, Markenblau, 4-fach gezeichnet."""
    s = px * 4 / 24
    im = Image.new("RGBA", (px * 4, px * 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    w = round(2.2 * s)
    col = BRAND + (255,)
    def p(x, y): return (x * s, y * s)
    d.line([p(11, 5), p(6, 5)], fill=col, width=w)
    d.arc([p(3, 5), p(7, 9)], 180, 270, fill=col, width=w)
    d.line([p(3, 7), p(3, 18)], fill=col, width=w)
    d.arc([p(3, 16), p(7, 20)], 90, 180, fill=col, width=w)
    d.line([p(5, 20), p(17, 20)], fill=col, width=w)
    d.arc([p(15, 16), p(19, 20)], 0, 90, fill=col, width=w)
    d.line([p(19, 18), p(19, 13)], fill=col, width=w)
    d.line([p(15, 3), p(21, 3)], fill=col, width=w)
    d.line([p(21, 3), p(21, 9)], fill=col, width=w)
    d.line([p(10, 14), p(21, 3)], fill=col, width=w)
    for (x, y) in [(11, 5), (19, 13), (15, 3), (21, 3), (21, 9), (10, 14)]:
        d.ellipse([p(x - 1.1, y - 1.1), p(x + 1.1, y + 1.1)], fill=col)
    im.resize((px, px), Image.LANCZOS).save(OUT / "extern.png", optimize=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    logo(); dots(); extern()
    for f in sorted(OUT.iterdir()):
        print(f.name, f.stat().st_size, "Bytes")
