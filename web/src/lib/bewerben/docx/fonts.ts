/** Welche Schriften die Vorlage nutzt und ob der PDF-Dienst sie hat. Die Liste muss zu pdf-dienst/Dockerfile passen. */
import type { Element } from '@xmldom/xmldom';
import { A, Docx, W, descendants } from './ooxml';

/** Schriften im PDF-Dienst (Gotenberg-Bild plus pdf-dienst/Dockerfile). */
export const PDF_FONTS = [
  // Microsoft Core Fonts
  'Andale Mono', 'Arial', 'Arial Black', 'Comic Sans MS', 'Courier New', 'Georgia', 'Impact', 'Times New Roman',
  'Trebuchet MS', 'Verdana', 'Webdings',
  // freie Schriften
  'Carlito', 'Caladea', 'Liberation Sans', 'Liberation Serif', 'Liberation Mono',
  'DejaVu Sans', 'DejaVu Serif', 'DejaVu Sans Mono', 'Open Sans', 'Roboto', 'Lato', 'Noto Sans', 'Noto Serif',
  'Source Sans Pro', 'Source Sans 3', 'Montserrat', 'Symbol', 'Wingdings',
];

/** Schriften, die LibreOffice durch eine maßgleiche freie Schrift ersetzt (Zeilen- und Seitenumbruch bleiben gleich). */
export const METRIC_TWINS: Record<string, string> = {
  calibri: 'Carlito',
  cambria: 'Caladea',
  'calibri light': 'Carlito',
  helvetica: 'Liberation Sans',
  // Aptos (Office-Standard seit 2023) darf nicht weitergegeben werden. Lato kommt ihr unter den freien Schriften am
  // nächsten (gemessen: Breite +3 %, Zeilenhöhe −2 %); die Zuordnung steht in pdf-dienst/Dockerfile.
  aptos: 'Lato',
  'aptos display': 'Lato',
  'aptos narrow': 'Lato',
};

const IGNORE = /^(symbol|wingdings|webdings|ms mincho|ms gothic|simsun|mangal|times new roman \(.*\))$/i;

/** Schriften, die im Text wirklich vorkommen: direkte Angaben in Brief, Kopf-/Fußzeilen und den benutzten
 *  Formatvorlagen (Standard-Vorlagen, verwendete Vorlagen und deren Basis), dazu die Design-Schriften (z. B. Aptos,
 *  Calibri), wenn eine Angabe auf das Design verweist oder gar keine Schrift gesetzt ist. Unbenutzte Vorlagen, die Word
 *  mitschleppt (z. B. "HTML vorformatiert" mit Courier), zählen nicht. */
export async function usedFonts(docx: Docx): Promise<string[]> {
  const found = new Set<string>();
  let theme = false;
  const take = (el: Element) => {
    for (const f of descendants(el, W, 'rFonts')) {
      for (const attr of ['ascii', 'hAnsi']) {
        const v = f.getAttributeNS(W, attr);
        if (v) found.add(v);
      }
      if (f.getAttributeNS(W, 'asciiTheme') || f.getAttributeNS(W, 'hAnsiTheme')) theme = true;
    }
  };
  const parts = [...docx.parts.values()];
  for (const doc of parts) if (doc.documentElement) take(doc.documentElement);

  const styles = await docx.xml('word/styles.xml');
  if (styles) {
    for (const d of descendants(styles, W, 'docDefaults')) take(d);
    const byId = new Map<string, Element>();
    for (const s of descendants(styles, W, 'style')) byId.set(s.getAttributeNS(W, 'styleId') ?? '', s);
    const wanted: string[] = [];
    for (const doc of parts) {
      for (const tag of ['pStyle', 'rStyle', 'tblStyle', 'numStyle']) {
        for (const r of descendants(doc, W, tag)) wanted.push(r.getAttributeNS(W, 'val') ?? '');
      }
    }
    for (const [id, s] of byId) if (s.getAttributeNS(W, 'default') === '1' || s.getAttributeNS(W, 'default') === 'true') wanted.push(id);
    const seen = new Set<string>();
    while (wanted.length) {
      const id = wanted.pop()!;
      const s = byId.get(id);
      if (!s || seen.has(id)) continue;
      seen.add(id);
      take(s);
      for (const tag of ['basedOn', 'link']) {
        for (const r of descendants(s, W, tag)) wanted.push(r.getAttributeNS(W, 'val') ?? '');
      }
    }
  }
  if (theme || !found.size) {
    const t = await docx.xml('word/theme/theme1.xml');
    if (t) {
      for (const scheme of ['minorFont', 'majorFont']) {
        const box = descendants(t, A, scheme)[0];
        const latin = box ? descendants(box, A, 'latin')[0] : undefined;
        const face = latin?.getAttribute('typeface');
        if (face) found.add(face);
      }
    }
  }
  return [...found].filter((f) => !IGNORE.test(f)).sort();
}

export type FontReport = { missing: string[]; replaced: { font: string; by: string }[] };

export function checkFonts(fonts: string[], available: string[] = PDF_FONTS): FontReport {
  const have = new Set(available.map((f) => f.toLowerCase()));
  const missing: string[] = [];
  const replaced: { font: string; by: string }[] = [];
  for (const f of fonts) {
    const key = f.toLowerCase();
    if (have.has(key)) continue;
    if (METRIC_TWINS[key]) replaced.push({ font: f, by: METRIC_TWINS[key] });
    else missing.push(f);
  }
  return { missing, replaced };
}
