/**
 * Anschreiben in eine Kopie der Vorlage einsetzen. Die KI liefert nur Text; hier wird er an die zugeordneten Stellen
 * gesetzt. Feste Absätze (eigener Name, Adresse, Grußformel, Unterschrift …) werden nie angefasst, Absätze mit
 * Bildern nie entfernt. Danach wird geprüft: feste Absätze unverändert, Grußformel genau einmal, Bilder vollständig.
 */
import type { Element } from '@xmldom/xmldom';
import { dateLikeTemplate, type Ymd } from './date';
import { Docx, W, attached, canRemove, cloneParaAfter, paraHasObject, paraText, removePara, setCaption, setText } from './ooxml';
import { CAPTION_PREFIX, CLOSING, closingText, isClosing, type Role, type TemplatePara } from './template';

export type LetterValues = {
  betreff: string;
  anrede: string;
  absaetze: string[];
  firma?: string | null;
  ansprechpartner?: string | null;
  /** Adresszeilen, z. B. ["Hauptstraße 1", "80331 München"] */
  adresse?: string[];
  today?: Ymd;
  /** Sprache des Anschreibens. Weicht sie von der Vorlage ab, werden Datum und Grußformel angepasst. */
  lang?: 'de' | 'en';
  /** Übersetzte Bildunterschriften je Absatz-ID: neues Wort vorne ("Abbildung") und Beschreibung. */
  captions?: Record<string, { label: string; body: string }>;
};

/** Englische Grußformel statt einer deutschen. Nur die Formel wird getauscht; Komma, Zeilenumbruch und Name danach
 *  ("Mit freundlichen Grüßen,\nMax Muster") bleiben stehen. */
export function englishClosing(text: string): string | null {
  const m = text.match(CLOSING);
  if (!m || /regards|sincerely|yours/i.test(m[0])) return null;
  return `${text.slice(0, m.index)}${m[0].match(/^\s*/)![0]}Kind regards${text.slice((m.index ?? 0) + m[0].length)}`;
}

/** Deutsche Grußformel statt einer englischen ("Kind regards," → "Mit freundlichen Grüßen"); das Komma danach fällt
 *  weg (im Deutschen üblich), der Name danach bleibt stehen. */
export function germanClosing(text: string): string | null {
  const m = text.match(CLOSING);
  if (!m || !/regards|sincerely|yours/i.test(m[0])) return null;
  const rest = text.slice((m.index ?? 0) + m[0].length).replace(/^\s*,/, '');
  return `${text.slice(0, m.index)}${m[0].match(/^\s*/)![0]}Mit freundlichen Grüßen${rest}`;
}

export type FillResult = { data: Uint8Array; problems: string[] };

const isEmptyPara = (el: Element) => !paraText(el).trim() && !paraHasObject(el);

/** Leere Absätze direkt zwischen zwei Brieftext-Absätzen (gleicher Container, nur Leerzeilen dazwischen). */
function spacersBetween(a: Element, b: Element): Element[] | null {
  if (a.parentNode !== b.parentNode) return null;
  const out: Element[] = [];
  for (let n = a.nextSibling; n && n !== b; n = n.nextSibling) {
    if (n.nodeType !== 1) continue;
    const el = n as Element;
    if (el.namespaceURI === W && el.localName === 'p' && isEmptyPara(el)) out.push(el);
    else if (el.namespaceURI === W && (el.localName === 'bookmarkStart' || el.localName === 'bookmarkEnd' || el.localName === 'proofErr')) continue;
    else return null;
  }
  return out;
}

/** Leerzeilen direkt vor einem Absatz (für Vorlagen mit nur einem Brieftext-Absatz). */
function spacersBefore(p: Element): Element[] {
  const out: Element[] = [];
  for (let n = p.previousSibling; n; n = n.previousSibling) {
    if (n.nodeType !== 1) continue;
    const el = n as Element;
    if (el.namespaceURI === W && el.localName === 'p' && isEmptyPara(el)) out.unshift(el);
    else break;
  }
  return out.slice(-2);
}

export async function fillTemplate(src: ArrayBuffer | Uint8Array, template: TemplatePara[], v: LetterValues): Promise<FillResult> {
  const problems: string[] = [];
  const docx = await Docx.load(src);
  const imagesBefore = docx.imageCount();
  const paras = docx.paragraphs();
  const byId = new Map(paras.map((p) => [p.id, p]));

  // Gehört die Zuordnung zu dieser Datei? (gleiche IDs, gleicher Text)
  for (const t of template) {
    const p = byId.get(t.id);
    if (!p || p.text !== t.text) {
      return { data: new Uint8Array(), problems: ['Die gespeicherte Zuordnung passt nicht zur Vorlage. Bitte die Vorlage neu hochladen.'] };
    }
  }
  const roleOf = new Map<string, Role>(template.map((t) => [t.id, t.role]));
  const withRole = (r: Role) => paras.filter((p) => roleOf.get(p.id) === r).map((p) => p.el);

  // Brieftext-Block: Absätze und die Leerzeilen zwischen ihnen
  const body = withRole('brieftext');
  if (!body.length) return { data: new Uint8Array(), problems: ['Die Vorlage hat keinen Brieftext.'] };
  if (!v.absaetze.length) return { data: new Uint8Array(), problems: ['Der Brieftext ist leer.'] };
  const gaps: (Element[] | null)[] = body.map((el, i) => (i === 0 ? [] : spacersBetween(body[i - 1], el)));
  const inner = new Set(gaps.flatMap((g) => g ?? []));
  const pattern = body.length > 1 ? (gaps[body.length - 1] ?? []) : spacersBefore(body[0]);

  // Feste Absätze merken, um sie danach zu vergleichen
  // Andere Sprache als die Vorlage: die Grußformel (fester Absatz) wird übersetzt, sonst bleibt alles Feste unverändert
  const closingSwap = new Map<Element, string>();
  if (v.lang) {
    const swap = v.lang === 'en' ? englishClosing : germanClosing;
    for (const p of paras) {
      const out = (roleOf.get(p.id) ?? 'fix') === 'fix' ? swap(p.text) : null;
      if (out) closingSwap.set(p.el, out);
    }
  }
  // Bildunterschriften in die Sprache des Anschreibens (Format bleibt)
  for (const p of paras) {
    const c = v.captions?.[p.id];
    if (c && (roleOf.get(p.id) ?? 'fix') === 'fix') {
      setCaption(p.el, CAPTION_PREFIX, c.label, c.body);
      closingSwap.set(p.el, paraText(p.el));
    }
  }
  const fixed = paras
    .filter((p) => (roleOf.get(p.id) ?? 'fix') === 'fix' && !inner.has(p.el))
    .map((p) => ({ el: p.el, text: closingSwap.get(p.el) ?? p.text }));
  for (const [el, text] of closingSwap) if (paraText(el) !== text) setText(el, text);

  const setOrDrop = (els: Element[], values: string[]) => {
    els.forEach((el, i) => {
      const value = i < els.length - 1 ? (values[i] ?? '') : values.slice(i).join('\n');
      if (!value.trim() && canRemove(el)) removePara(el);
      else setText(el, value);
    });
  };

  for (const p of paras.filter((x) => roleOf.get(x.id) === 'datum')) setText(p.el, dateLikeTemplate(p.text, v.today, v.lang));
  setOrDrop(withRole('empfaenger_firma'), [v.firma?.trim() ?? '']);
  setOrDrop(withRole('empfaenger_ansprechpartner'), [v.ansprechpartner?.trim() ?? '']);
  setOrDrop(withRole('empfaenger_adresse'), (v.adresse ?? []).map((l) => l.trim()).filter(Boolean));
  setOrDrop(withRole('betreff'), [v.betreff.trim()]);
  setOrDrop(withRole('anrede'), [v.anrede.trim()]);

  // Brieftext: vorhandene Absätze ersetzen, bei mehr Absätzen den letzten klonen, bei weniger überzählige entfernen
  const n = body.length;
  const m = v.absaetze.length;
  for (let i = 0; i < Math.min(n, m); i++) setText(body[i], v.absaetze[i]);
  if (m > n) {
    let anchor = body[n - 1];
    for (let j = n; j < m; j++) {
      for (const s of pattern) anchor = cloneParaAfter(s, anchor);
      anchor = cloneParaAfter(body[n - 1], anchor);
      setText(anchor, v.absaetze[j]);
    }
  }
  for (let i = m; i < n; i++) {
    if (canRemove(body[i])) {
      removePara(body[i]);
      for (const s of gaps[i] ?? []) if (attached(s)) removePara(s);
    } else {
      setText(body[i], '');
    }
  }

  // Prüfen: feste Absätze unverändert
  const changed = fixed.filter((f) => !attached(f.el) || paraText(f.el) !== f.text).length;
  if (changed) problems.push(`${changed} feste Absätze wurden verändert.`);
  const data = await docx.save();

  // Prüfen am fertigen Dokument: Grußformel genau einmal, alle Bilder da
  const out = await Docx.load(data);
  const closings = out.paragraphs().filter((p) => isClosing(p.text)).length;
  const expected = closingText(template) ? 1 : 0;
  if (closings !== expected) problems.push(`Grußformel ${closings}-mal statt ${expected}-mal im Dokument.`);
  if (out.imageCount() < imagesBefore) problems.push('Ein Bild (z. B. die Unterschrift) fehlt im Ergebnis.');
  return { data, problems };
}

/** Für Tests und Prüfungen: Text aller Absätze eines DOCX, ein Absatz je Eintrag. */
export async function docxParagraphTexts(data: ArrayBuffer | Uint8Array): Promise<{ id: string; text: string; where: string }[]> {
  const d = await Docx.load(data);
  return d.paragraphs().map((p) => ({ id: p.id, text: p.text, where: p.where }));
}

