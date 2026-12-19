"""Bilder für die Mails (liegen unter web/public/mail/, werden von stellen-scan.site geladen):
  logo.png    Zeichen von Stellen-Scan (Lupe im Scan-Rahmen) in Weiß, für den dunkelblauen Mail-Kopf
  scan.gif    Streifen (536 x 72 angezeigt): Punkteraster mit wandernder Scan-Linie und aufleuchtenden Treffern (wie die Dashboard-Karten)
  extern.png  Symbol "öffnet woanders" (Kästchen mit Pfeil) neben Stellentiteln
Alle in doppelter Größe gezeichnet (scharf auf hochauflösenden Bildschirmen). Neu erzeugen:
  python web/scripts/mail_bilder.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "public" / "mail"
NAVY = (20, 38, 74)          # #14264a, Grund des Mail-Kopfs (HEAD in scan/mail.py)
DOT = (88, 110, 150)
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


def scan(w=1072, h=144, frames=24):
    """Punkteraster 14 x 5, eine helle Linie wandert von links nach rechts; Treffer leuchten auf, wenn sie vorbeizieht."""
    cols, rows, gap = 22, 3, 48
    x0, y0 = (w - (cols - 1) * gap) / 2, (h - (rows - 1) * gap) / 2
    hits = {(c, r) for c in range(cols) for r in range(rows) if (c * 5 + r * 3) % 7 == 2}
    out = []
    for f in range(frames):
        sweep = -120 + (w + 240) * f / (frames - 1)
        im = Image.new("RGB", (w, h), NAVY)
        d = ImageDraw.Draw(im)
        for i in range(120):  # Schweif der Scan-Linie: nach links auslaufender heller Streifen
            x = sweep - i
            if 0 <= x < w:
                a = (1 - i / 120) ** 2 * 0.35
                col = tuple(round(NAVY[k] + (SILVER[k] - NAVY[k]) * a) for k in range(3))
                d.line([(x, 0), (x, h)], fill=col)
        for c in range(cols):
            for r in range(rows):
                x, y = x0 + c * gap, y0 + r * gap
                near = max(0.0, 1 - abs(x - sweep) / 90)
                if (c, r) in hits and x < sweep:
                    rad = 8
                    glow = max(0.35, 1 - (sweep - x) / 600)
                    col = tuple(round(DOT[k] + (255 - DOT[k]) * glow) for k in range(3))
                else:
                    rad = 3.5 + 2 * near
                    col = tuple(round(DOT[k] + (SILVER[k] - DOT[k]) * near) for k in range(3))
                d.ellipse([x - rad, y - rad, x + rad, y + rad], fill=col)
        out.append(im.convert("P", palette=Image.ADAPTIVE, colors=32))
    out[0].save(OUT / "scan.gif", save_all=True, append_images=out[1:], duration=[90] * (frames - 1) + [900],
                loop=0, optimize=True)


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
    logo(); scan(); extern()
    for f in sorted(OUT.iterdir()):
        print(f.name, f.stat().st_size, "Bytes")
