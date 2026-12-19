/**
 * Word-Dateien (DOCX) auf XML-Ebene lesen und ändern, ohne etwas zu verlieren, was wir nicht kennen.
 *
 * Ein DOCX ist ein ZIP mit XML-Teilen. Absätze (w:p) stehen im Brief (word/document.xml), in Kopf- und Fußzeilen
 * (word/header*.xml, word/footer*.xml), in Tabellen (w:tc) und in Textfeldern (w:txbxContent). Textfelder stehen oft
 * doppelt in mc:AlternateContent: einmal für neues Word (mc:Choice), einmal als Rückfall für altes (mc:Fallback).
 * Wir zählen nur die Choice-Absätze und ändern den Zwilling im Fallback immer mit.
 *
 * Bewusst ohne Next.js-Abhängigkeit, damit die Tests ohne Server laufen.
 */
import JSZip from 'jszip';
import { DOMParser, XMLSerializer, type Document, type Element, type Node } from '@xmldom/xmldom';

export const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
export const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
export const V = 'urn:schemas-microsoft-com:vml';
export const W14 = 'http://schemas.microsoft.com/office/word/2010/wordml';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';

export type Where = 'brief' | 'tabelle' | 'textfeld' | 'kopfzeile' | 'fusszeile';

/** Ein Absatz der Vorlage mit stabiler ID: Teil + laufende Nummer, z. B. "body:12", "header1:0". */
export type Para = {
  id: string;
  part: string;
  el: Element;
  where: Where;
  /** Verständliche Ortsangabe für die Oberfläche, z. B. "Textfeld 2" oder "Kopfzeile". */
  label: string;
  text: string;
  /** Bilder, Formen, Textfeld-Anker oder eingebettete Objekte direkt in diesem Absatz. */
  objects: number;
  images: number;
  /** Tabelle, in der der Absatz steht (z. B. "body:t0"), sonst null. */
  table: string | null;
};

const ELEMENT = 1;

function isEl(n: Node | null | undefined): n is Element {
  return Boolean(n) && (n as Node).nodeType === ELEMENT;
}

function is(n: Node | null | undefined, ns: string, local: string): n is Element {
  return isEl(n) && n.namespaceURI === ns && n.localName === local;
}

export function children(el: Element, ns?: string, local?: string): Element[] {
  const out: Element[] = [];
  for (let c = el.firstChild; c; c = c.nextSibling) {
    if (isEl(c) && (!ns || (c.namespaceURI === ns && c.localName === local))) out.push(c);
  }
  return out;
}

export function descendants(el: Element | Document, ns: string, local: string): Element[] {
  const list = el.getElementsByTagNameNS(ns, local);
  const out: Element[] = [];
  for (let i = 0; i < list.length; i++) out.push(list.item(i) as Element);
  return out;
}

function ancestor(n: Node, ns: string, local: string, stop?: Node): Element | null {
  for (let p = n.parentNode; p && p !== stop; p = p.parentNode) if (is(p, ns, local)) return p;
  return null;
}

/** Nächster umgebender Absatz (nicht der Knoten selbst). */
export function parentPara(n: Node): Element | null {
  return ancestor(n, W, 'p');
}

export function inFallback(n: Node): boolean {
  return ancestor(n, MC, 'Fallback') !== null;
}

/** Text eines Absatzes, ohne den Text verschachtelter Textfelder. Tab = \t, Zeilenumbruch = \n. */
export function paraText(p: Element): string {
  let out = '';
  const walk = (n: Element) => {
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (!isEl(c)) continue;
      if (c.namespaceURI === MC && c.localName === 'Fallback') continue;
      if (c.namespaceURI === W) {
        if (c.localName === 'p' || c.localName === 'txbxContent') continue; // eigener Absatz
        if (c.localName === 't') { out += c.textContent ?? ''; continue; }
        if (c.localName === 'tab' && parentIs(c, 'r')) { out += '\t'; continue; }
        if ((c.localName === 'br' && c.getAttributeNS(W, 'type') !== 'page') || c.localName === 'cr') { out += '\n'; continue; }
        if (c.localName === 'noBreakHyphen') { out += '-'; continue; }
        if (c.localName === 'delText' || c.localName === 'instrText') continue;
      }
      walk(c);
    }
  };
  walk(p);
  return out;
}

function parentIs(el: Element, local: string) {
  return is(el.parentNode, W, local);
}

/** Bilder und andere Objekte, die direkt zu diesem Absatz gehören (nicht zu verschachtelten Textfeld-Absätzen). */
function countObjects(p: Element) {
  const own = (n: Element) => parentPara(n) === p && !insideFallbackOf(n, p);
  const objects = [...descendants(p, W, 'drawing'), ...descendants(p, W, 'pict'), ...descendants(p, W, 'object')].filter(own).length;
  const images = [...descendants(p, A, 'blip'), ...descendants(p, V, 'imagedata')].filter((n) => !insideFallbackOf(n, p) && ownerPara(n) === p).length;
  return { objects, images };
}

/** Bild in einem Textfeld gehört zum Absatz im Textfeld, nicht zum Anker-Absatz. */
function ownerPara(n: Element) {
  return parentPara(n);
}

function insideFallbackOf(n: Element, p: Element) {
  return ancestor(n, MC, 'Fallback', p) !== null;
}

export function partShort(name: string) {
  const m = name.match(/^word\/(header\d*|footer\d*)\.xml$/);
  return m ? m[1] : 'body';
}

/** Die DOCX-Datei mit allen Teilen, in denen Absätze stehen können. */
export class Docx {
  private constructor(
    readonly zip: JSZip,
    readonly parts: Map<string, Document>,
  ) {}

  static async load(data: ArrayBuffer | Uint8Array): Promise<Docx> {
    const zip = await JSZip.loadAsync(data);
    if (!zip.file('word/document.xml')) throw new Error('Keine Word-Datei (word/document.xml fehlt).');
    const names = Object.keys(zip.files)
      .filter((n) => n === 'word/document.xml' || /^word\/(header|footer)\d*\.xml$/.test(n))
      .sort((a, b) => (a === 'word/document.xml' ? -1 : b === 'word/document.xml' ? 1 : a.localeCompare(b, 'en', { numeric: true })));
    const parts = new Map<string, Document>();
    for (const n of names) parts.set(n, parseXml(await zip.file(n)!.async('string')));
    return new Docx(zip, parts);
  }

  async xml(name: string): Promise<Document | null> {
    if (this.parts.has(name)) return this.parts.get(name)!;
    const f = this.zip.file(name);
    return f ? parseXml(await f.async('string')) : null;
  }

  /** Alle Absätze in fester Reihenfolge: erst der Brief, dann Kopf- und Fußzeilen. */
  paragraphs(): Para[] {
    const out: Para[] = [];
    for (const [name, doc] of this.parts) {
      const short = partShort(name);
      const boxes = descendants(doc, W, 'txbxContent').filter((b) => !inFallback(b));
      const ps = descendants(doc, W, 'p').filter((p) => !inFallback(p));
      const tables = descendants(doc, W, 'tbl').filter((t) => !inFallback(t));
      ps.forEach((el, i) => {
        const box = ancestor(el, W, 'txbxContent');
        const inTable = ancestor(el, W, 'tc') !== null;
        const area = short.startsWith('header') ? 'kopfzeile' : short.startsWith('footer') ? 'fusszeile' : null;
        const where: Where = box ? 'textfeld' : area ?? (inTable ? 'tabelle' : 'brief');
        const boxLabel = box ? `Textfeld ${boxes.indexOf(box) + 1}` : inTable ? 'Tabelle' : '';
        const areaLabel = area === 'kopfzeile' ? 'Kopfzeile' : area === 'fusszeile' ? 'Fußzeile' : '';
        const label = [areaLabel, boxLabel].filter(Boolean).join(', ') || 'Brief';
        const tbl = inTable ? ancestor(el, W, 'tbl') : null;
        const table = tbl ? `${short}:t${tables.indexOf(tbl)}` : null;
        out.push({ id: `${short}:${i}`, part: name, el, where, label, text: paraText(el), ...countObjects(el), table });
      });
    }
    return out;
  }

  /** Alle Bilder im Dokument (ohne die doppelten im Fallback). */
  imageCount(): number {
    let n = 0;
    for (const doc of this.parts.values()) {
      n += [...descendants(doc, A, 'blip'), ...descendants(doc, V, 'imagedata')].filter((x) => !inFallback(x)).length;
    }
    return n;
  }

  async save(): Promise<Uint8Array> {
    const ser = new XMLSerializer();
    for (const [name, doc] of this.parts) this.zip.file(name, ser.serializeToString(doc));
    return this.zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  /** Text aller Absätze, zum Auslesen eines Lebenslaufs oder alten Anschreibens. */
  plainText(): string {
    return this.paragraphs()
      .map((p) => p.text.trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }
}

export function parseXml(xml: string): Document {
  return new DOMParser().parseFromString(xml, 'text/xml');
}

// ---------------------------------------------------------------- Ändern

/** Der Zwilling eines Textfeld-Absatzes im mc:Fallback (gleiche Position), falls vorhanden. */
export function twinOf(p: Element): Element | null {
  for (let n: Node | null = p.parentNode; n; n = n.parentNode) {
    if (!is(n, MC, 'Choice')) continue;
    const ac = n.parentNode as Element | null;
    if (!is(ac, MC, 'AlternateContent')) return null;
    const fb = children(ac, MC, 'Fallback')[0];
    if (!fb) return null;
    const mine = descendants(n, W, 'p');
    const theirs = descendants(fb, W, 'p');
    const i = mine.indexOf(p);
    return i >= 0 && mine.length === theirs.length ? theirs[i] : null;
  }
  return null;
}

const TEXTISH = new Set(['t', 'tab', 'br', 'cr', 'sym', 'noBreakHyphen', 'softHyphen', 'lastRenderedPageBreak']);
const OBJECT = new Set(['drawing', 'pict', 'object']);

function ownRuns(p: Element): Element[] {
  return descendants(p, W, 'r').filter((r) => parentPara(r) === p);
}

function hasObject(r: Element) {
  return children(r).some((c) => c.namespaceURI === W && OBJECT.has(c.localName ?? '')) ||
    children(r).some((c) => c.namespaceURI === MC && c.localName === 'AlternateContent');
}

/** Absatz hat eigene Bilder/Formen/Textfeld-Anker: wird nie gelöscht. */
export function paraHasObject(p: Element): boolean {
  return ownRuns(p).some(hasObject);
}

/** Text eines Absatzes ersetzen: der Text kommt in den ersten Textlauf (behält dessen Schrift), die übrigen Läufe
 *  werden geleert. Felder (z. B. DATE) werden durch festen Text ersetzt. Bilder bleiben unberührt. */
export function setText(p: Element, text: string) {
  applyWithTwin(p, (x) => setTextOne(x, text));
}

function setTextOne(p: Element, text: string) {
  const doc = p.ownerDocument!;
  // Einfache Felder auspacken: ihr angezeigter Text bleibt als normaler Lauf
  for (const fs of descendants(p, W, 'fldSimple').filter((f) => parentPara(f) === p)) {
    while (fs.firstChild) fs.parentNode!.insertBefore(fs.firstChild, fs);
    fs.parentNode!.removeChild(fs);
  }
  const runs = ownRuns(p);
  let target: Element | null = null;
  for (const r of runs) {
    const kids = children(r);
    const field = kids.filter((c) => c.namespaceURI === W && (c.localName === 'fldChar' || c.localName === 'instrText'));
    const textish = kids.filter((c) => c.namespaceURI === W && TEXTISH.has(c.localName ?? '') && !(c.localName === 'br' && c.getAttributeNS(W, 'type') === 'page'));
    if (!target && textish.some((c) => c.localName === 't' || c.localName === 'tab' || c.localName === 'sym')) target = r;
    for (const c of [...field, ...textish]) r.removeChild(c);
    if (r !== target && !hasObject(r) && children(r).every((c) => c.namespaceURI === W && c.localName === 'rPr')) {
      r.parentNode!.removeChild(r);
    }
  }
  if (!text) {
    if (target && children(target).every((c) => c.localName === 'rPr')) target.parentNode!.removeChild(target);
    return;
  }
  if (!target) {
    target = doc.createElementNS(W, 'w:r');
    const markProps = children(children(p, W, 'pPr')[0] ?? p, W, 'rPr')[0];
    if (markProps && parentIs(markProps, 'pPr')) {
      const rPr = markProps.cloneNode(true) as Element;
      for (const c of children(rPr)) if (['ins', 'del', 'rPrChange', 'moveFrom', 'moveTo'].includes(c.localName ?? '')) rPr.removeChild(c);
      target.appendChild(rPr);
    }
    p.appendChild(target);
  }
  appendText(target, text);
}

function appendText(r: Element, text: string) {
  const doc = r.ownerDocument!;
  text.split('\n').forEach((line, i) => {
    if (i > 0) r.appendChild(doc.createElementNS(W, 'w:br'));
    line.split('\t').forEach((piece, j) => {
      if (j > 0) r.appendChild(doc.createElementNS(W, 'w:tab'));
      if (!piece) return;
      const t = doc.createElementNS(W, 'w:t');
      t.setAttributeNS(XML_NS, 'xml:space', 'preserve');
      t.appendChild(doc.createTextNode(piece));
      r.appendChild(t);
    });
  });
}

/**
 * Bildunterschrift übersetzen, ohne ihr Format anzutasten: Das Wort vorne ("Figure") wird ersetzt, Nummernfeld und
 * Doppelpunkt bleiben, der Beschreibungstext kommt in die Läufe, in denen er stand (also z. B. nicht fett).
 */
export function setCaption(p: Element, prefix: RegExp, label: string, body: string) {
  applyWithTwin(p, (x) => setCaptionOne(x, prefix, label, body));
}

function setCaptionOne(p: Element, prefix: RegExp, label: string, body: string) {
  const ts = descendants(p, W, 't').filter((t) => parentPara(t) === p);
  const full = ts.map((t) => t.textContent ?? '').join('');
  const m = full.match(prefix);
  const w = full.match(/^(\s*)([A-Za-zÄÖÜäöü]+\.?)/);
  if (!m) return;
  const wStart = w ? w[1].length : -1;
  const wEnd = w ? wStart + w[2].length : -1;
  const bodyAt = m[0].length;
  let pos = 0;
  let bodyDone = false;
  for (const t of ts) {
    const text = t.textContent ?? '';
    const start = pos;
    const end = pos + text.length;
    pos = end;
    let head = text; // Teil vor der Beschreibung
    let tail = ''; // Teil ab der Beschreibung
    if (end > bodyAt) {
      head = text.slice(0, Math.max(0, bodyAt - start));
      tail = bodyDone ? '' : body;
      bodyDone = true;
    }
    if (w && start <= wStart && end >= wEnd) head = head.slice(0, wStart - start) + label + head.slice(wEnd - start);
    const next = head + tail;
    if (next !== text) {
      while (t.firstChild) t.removeChild(t.firstChild);
      t.appendChild(t.ownerDocument!.createTextNode(next));
      t.setAttribute('xml:space', 'preserve');
    }
  }
}

function applyWithTwin(p: Element, fn: (x: Element) => void) {
  const twin = twinOf(p);
  fn(p);
  if (twin) fn(twin);
}

/** Darf dieser Absatz entfernt werden? Nicht mit Bildern/Objekten, nicht mit Abschnittswechsel, nicht als letzter
 *  Absatz einer Tabellenzelle oder eines Textfelds (Word verlangt dort mindestens einen). */
export function canRemove(p: Element): boolean {
  if (paraHasObject(p)) return false;
  const pPr = children(p, W, 'pPr')[0];
  if (pPr && children(pPr, W, 'sectPr').length) return false;
  const parent = p.parentNode as Element;
  if (is(parent, W, 'tc') || is(parent, W, 'txbxContent')) return children(parent, W, 'p').length > 1;
  return true;
}

export function removePara(p: Element) {
  applyWithTwin(p, (x) => x.parentNode?.removeChild(x));
}

/** Kopie eines Absatzes mit gleichem Format, ohne Bilder, Lesezeichen, Kommentare und Abschnittswechsel. */
export function cloneParaAfter(source: Element, after: Element): Element {
  const twinSource = twinOf(source);
  const twinAfter = twinOf(after);
  const copy = cleanClone(source);
  after.parentNode!.insertBefore(copy, after.nextSibling);
  if (twinSource && twinAfter) {
    const t = cleanClone(twinSource);
    twinAfter.parentNode!.insertBefore(t, twinAfter.nextSibling);
  }
  return copy;
}

function cleanClone(p: Element): Element {
  const copy = p.cloneNode(true) as Element;
  for (const r of ownRuns(copy)) if (hasObject(r)) r.parentNode!.removeChild(r);
  for (const local of ['bookmarkStart', 'bookmarkEnd', 'commentRangeStart', 'commentRangeEnd', 'commentReference']) {
    for (const el of descendants(copy, W, local)) el.parentNode?.removeChild(el);
  }
  const pPr = children(copy, W, 'pPr')[0];
  if (pPr) for (const s of children(pPr, W, 'sectPr')) pPr.removeChild(s);
  copy.removeAttributeNS(W14, 'paraId');
  copy.removeAttributeNS(W14, 'textId');
  return copy;
}

/** Hängt der Knoten (noch) im Dokument? */
export function attached(el: Element): boolean {
  let n: Node | null = el;
  while (n && n.parentNode) n = n.parentNode;
  return n?.nodeType === 9;
}
