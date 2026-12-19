/**
 * Stellenbeschreibung beschaffen. Reihenfolge:
 *  1. Stelle der Arbeitsagentur: öffentliche Jobsuche-Schnittstelle (jobdetails). Hat sie eine externe Adresse, ist sie
 *     nur eine Weiterleitung: dann zuerst die Originalanzeige.
 *  2. Originalanzeige direkt laden (strukturierte Beschreibung JSON-LD, sonst Seitentext ohne Menüs, Cookie-Banner und
 *     Fußzeile); liefert das nichts (Seite lädt nur per JavaScript), im echten Browser des PDF-Dienstes.
 *  3. Kurztext der Arbeitsagentur.
 *  4. Nichts gefunden: der Nutzer fügt die Beschreibung selbst ein (macht die Oberfläche).
 * Gibt Kandidaten in dieser Reihenfolge zurück; ob ein Text wirklich die Anzeige ist, prüft danach die KI.
 */
import { parse, type HTMLElement } from 'node-html-parser';

export type PostingRef = {
  url: string;
  link_url?: string | null;
  company?: string | null;
  title?: string | null;
  location?: string | null;
};

export type TextSource = 'arbeitsagentur' | 'anzeige' | 'browser' | 'kurztext' | 'manuell' | 'beispiel';

export type Candidate = { source: TextSource; text: string; url?: string };

/** Angaben der Arbeitsagentur, die beim Ausfüllen helfen (nicht erfunden, aus der Schnittstelle). */
export type BaFacts = {
  refnr: string;
  firma: string | null;
  titel: string | null;
  arbeitsort: string | null; // "Straße Nr, PLZ Ort" des Arbeitsorts
  arbeitgeberAdresse: string | null;
  externeUrl: string | null;
};

/** originalUrl: die Originalanzeige, die direkt nicht lesbar war (für einen zweiten Versuch im Browser). */
export type Loaded = { candidates: Candidate[]; ba: BaFacts | null; tried: string[]; originalUrl: string | null };

export type Deps = {
  /** HTML einer öffentlichen Seite (ohne private Adressen). null: nicht erreichbar oder Fehler. */
  getHtml: (url: string, timeoutMs: number) => Promise<string | null>;
  /** JSON der Arbeitsagentur zu einer Referenznummer; null: nicht gefunden oder Fehler. */
  getBa: (refnr: string, timeoutMs: number) => Promise<Record<string, unknown> | null>;
  /** Seite im echten Browser öffnen und den sichtbaren Text liefern (optional). */
  render?: (url: string, timeoutMs: number) => Promise<string | null>;
};

export const TIMEOUT_MS = 30_000;
export const MIN_TEXT = 300;
export const MAX_TEXT = 15_000;

const BA_DETAIL = /arbeitsagentur\.de\/jobsuche\/jobdetail\/([^/?#]+)/;

export function baRefnr(url: string): string | null {
  const m = url.match(BA_DETAIL);
  return m ? decodeURIComponent(m[1]) : null;
}

export function baDetailsUrl(refnr: string) {
  const b64 = Buffer.from(refnr, 'utf-8').toString('base64');
  return `https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v4/jobdetails/${b64}`;
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/** Feld unabhängig von Groß-/Kleinschreibung (externeUrl, externeURL). */
function field(o: Record<string, unknown>, re: RegExp): unknown {
  const k = Object.keys(o).find((x) => re.test(x));
  return k ? o[k] : undefined;
}

function address(a: unknown): string | null {
  if (!a || typeof a !== 'object') return null;
  const o = a as Record<string, unknown>;
  const street = [str(o.strasse), str(o.hausnummer)].filter(Boolean).join(' ');
  const town = [str(o.plz), str(o.ort)].filter(Boolean).join(' ');
  const s = [street, town].filter(Boolean).join(', ');
  return s || null;
}

export function baFacts(refnr: string, d: Record<string, unknown>): BaFacts {
  const lok = Array.isArray(d.stellenlokationen) ? (d.stellenlokationen[0] as Record<string, unknown>) : null;
  const ext = str(field(d, /^externeur[li]$/i));
  return {
    refnr,
    firma: str(d.firma),
    titel: str(d.stellenangebotsTitel) ?? str(d.titel),
    arbeitsort: address(lok?.adresse),
    arbeitgeberAdresse: address(field(d, /^arbeitgeberadresse$/i)),
    externeUrl: ext && /^https?:\/\//.test(ext) ? ext : null,
  };
}

/** Markdown-artigen BA-Text ("**Fett**") in schlichten Text bringen. */
function baText(d: Record<string, unknown>): string {
  return (str(d.stellenangebotsBeschreibung) ?? '').replace(/\*\*|__/g, '').replace(/\n{3,}/g, '\n\n').trim();
}

const NOISE = /cookie|consent|gdpr|dsgvo-banner|onetrust|usercentrics|borlabs|cookiebot|klaro|cmp-|privacy-banner|newsletter/i;

function clean(text: string) {
  return text
    .replace(/[ \t ]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function htmlToText(html: string) {
  return clean(parse(`<div>${html}</div>`).structuredText);
}

/** JSON-LD JobPosting der Seite (Pflichtangabe für Google for Jobs, haben die meisten Bewerbersysteme). */
function jobPostingLd(root: HTMLElement): Record<string, unknown> | null {
  for (const s of root.querySelectorAll('script[type="application/ld+json"]')) {
    let data: unknown;
    try {
      data = JSON.parse(s.textContent);
    } catch {
      continue;
    }
    const items: unknown[] = Array.isArray(data)
      ? data
      : data && typeof data === 'object' && Array.isArray((data as Record<string, unknown>)['@graph'])
        ? ((data as Record<string, unknown>)['@graph'] as unknown[])
        : [data];
    for (const it of items) {
      if (it && typeof it === 'object') {
        const t = (it as Record<string, unknown>)['@type'];
        if (t === 'JobPosting' || (Array.isArray(t) && t.includes('JobPosting'))) return it as Record<string, unknown>;
      }
    }
  }
  return null;
}

/** Zweiter Versuch im echten Browser (eigener Aufruf, damit jeder Schritt kurz bleibt). */
export async function renderOriginal(url: string, deps: Required<Pick<Deps, 'render'>>): Promise<Candidate | null> {
  const shown = await deps.render(url, TIMEOUT_MS).catch(() => null);
  const t = shown ? clean(shown) : '';
  return t.length >= MIN_TEXT ? { source: 'browser', text: t.slice(0, MAX_TEXT), url } : null;
}

/** Anzeigentext aus HTML: JSON-LD-Beschreibung (mit Firma und Ort davor), sonst Hauptinhalt ohne Navigation, Kopf,
 *  Fuß, Formulare und Cookie-Banner. "" wenn zu wenig Text (Seite lädt per JavaScript). */
export function adTextFromHtml(html: string): string {
  const root = parse(html, { blockTextElements: { script: true, style: true, noscript: true } });
  const ld = jobPostingLd(root);
  if (ld && typeof ld.description === 'string') {
    const org = ld.hiringOrganization as Record<string, unknown> | undefined;
    const head = [
      str(ld.title) ? `Stellentitel: ${str(ld.title)}` : '',
      org && str(org.name) ? `Firma: ${str(org.name)}` : '',
      ld.identifier && typeof ld.identifier === 'object' && str((ld.identifier as Record<string, unknown>).value)
        ? `Referenznummer: ${str((ld.identifier as Record<string, unknown>).value)}`
        : '',
    ].filter(Boolean);
    const text = htmlToText(ld.description);
    if (text.length >= MIN_TEXT) return [...head, '', text].join('\n').trim().slice(0, MAX_TEXT);
  }
  for (const el of root.querySelectorAll('script, style, noscript, nav, header, footer, form, svg, iframe, aside, button, [role="dialog"], [aria-modal="true"]')) {
    el.remove();
  }
  for (const el of root.querySelectorAll('[id], [class]')) {
    const tag = `${el.getAttribute('id') ?? ''} ${el.getAttribute('class') ?? ''}`;
    if (NOISE.test(tag)) el.remove();
  }
  // Manche Bewerberportale (z. B. SAP SuccessFactors) teilen die Beschreibung auf mehrere Blöcke auf
  // (Firma, Aufgaben, Profil): alle nehmen, verschachtelte nur einmal.
  const parts = root.querySelectorAll('[itemprop="description"]');
  const outer = parts.filter((el) => !parts.some((o) => o !== el && contains(o, el)));
  const box = root.querySelector('main') ?? root.querySelector('article') ?? root.querySelector('body') ?? root;
  const text = clean(outer.length ? outer.map((el) => el.structuredText).join('\n\n') : box.structuredText);
  return text.length >= MIN_TEXT ? text.slice(0, MAX_TEXT) : '';
}

function contains(outer: HTMLElement, inner: HTMLElement) {
  for (let n = inner.parentNode; n; n = n.parentNode) if (n === outer) return true;
  return false;
}

// ---------------------------------------------------------------- Anschrift aus dem Impressum

/** Link zum Impressum auf der Startseite der Firma; null, wenn keiner zu finden ist. */
export function impressumUrl(html: string, base: string): string | null {
  const root = parse(html);
  for (const a of root.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href') ?? '';
    if (!/impressum|imprint|legal[-_ ]?notice/i.test(`${a.text} ${href}`)) continue;
    try {
      const u = new URL(href, base);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    } catch {
      // ungültiger Link
    }
  }
  return null;
}

const STREET = /^[A-ZÄÖÜ][A-Za-zÄÖÜäöüß.' -]{1,50}\s\d{1,4}\s?[a-zA-Z]?(\s?[-–/]\s?\d{1,4}\s?[a-zA-Z]?)?$/;
const CITY = /^(?:D-)?(\d{5})\s+([A-ZÄÖÜ][A-Za-zÄÖÜäöüß.() /-]{1,40})$/;

/**
 * Postanschrift aus einem Impressum (in Deutschland Pflicht): die erste Zeile "Straße Nr" mit "PLZ Ort" direkt
 * darunter oder dahinter. Postfächer zählen nicht. Leere Liste, wenn nichts sicher erkannt wird.
 */
export function addressFromImpressum(html: string): string[] {
  const root = parse(html, { blockTextElements: { script: true, style: true, noscript: true } });
  for (const el of root.querySelectorAll('script, style, noscript')) el.remove();
  const lines = root.structuredText.split('\n').flatMap((l) => l.split(/\s*[,|·]\s*/)).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  for (let i = 1; i < lines.length; i++) {
    const city = lines[i].match(CITY);
    const street = lines[i - 1];
    if (city && STREET.test(street) && !/postfach|p\.?\s?o\.?\s?box/i.test(street)) return [street, `${city[1]} ${city[2].trim()}`];
  }
  return [];
}

/** Passt die Anschrift zum Arbeitsort der Anzeige? Ohne bekannten Ort: ja. */
export function addressFitsPlace(adresse: string[], location: string | null | undefined): boolean {
  if (!location?.trim()) return true;
  const m = adresse[adresse.length - 1]?.match(/^(\d{5})\s+(.+)$/);
  if (!m) return false;
  const norm = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  const city = norm(m[2]).split(/[\s(/-]+/)[0];
  const loc = norm(location);
  return loc.includes(m[1]) || (city.length >= 3 && loc.includes(city));
}

/** Notlösung: "PLZ Ort" aus dem Arbeitsort der Anzeige ("80313, München, Deutschland" → "80313 München"). */
export function addressFromPlace(location: string | null | undefined): string[] {
  const m = (location ?? '').match(/\b(\d{5})\b[\s,]+([A-ZÄÖÜ][A-Za-zÄÖÜäöüß.-]+(?: [A-ZÄÖÜa-zäöüß.-]+)*)/);
  if (!m || /^(deutschland|germany)$/i.test(m[2])) return [];
  return [`${m[1]} ${m[2].trim()}`];
}

async function original(url: string, deps: Deps, tried: string[], failed: string[]): Promise<Candidate | null> {
  const html = await deps.getHtml(url, TIMEOUT_MS).catch(() => null);
  const text = html ? adTextFromHtml(html) : '';
  tried.push(text ? 'anzeige' : html ? 'anzeige-ohne-text' : 'anzeige-nicht-erreichbar');
  if (text) return { source: 'anzeige', text, url };
  if (!deps.render) {
    failed.push(url);
    return null;
  }
  const shown = await deps.render(url, TIMEOUT_MS).catch(() => null);
  const t = shown ? clean(shown) : '';
  tried.push(t.length >= MIN_TEXT ? 'browser' : 'browser-ohne-text');
  return t.length >= MIN_TEXT ? { source: 'browser', text: t.slice(0, MAX_TEXT), url } : null;
}

export async function loadPosting(p: PostingRef, deps: Deps): Promise<Loaded> {
  const tried: string[] = [];
  const failed: string[] = [];
  const candidates: Candidate[] = [];
  const refnr = baRefnr(p.url);
  let ba: BaFacts | null = null;
  let short = '';
  if (refnr) {
    const d = await deps.getBa(refnr, TIMEOUT_MS).catch(() => null);
    tried.push(d ? 'arbeitsagentur' : 'arbeitsagentur-nicht-erreichbar');
    if (d) {
      ba = baFacts(refnr, d);
      short = baText(d);
    }
    const ext = ba?.externeUrl ?? (p.link_url && p.link_url !== p.url ? p.link_url : null);
    if (ba && !ba.externeUrl && short.length >= MIN_TEXT) {
      // Vollständige Anzeige direkt bei der Arbeitsagentur
      candidates.push({ source: 'arbeitsagentur', text: short.slice(0, MAX_TEXT), url: p.url });
    } else if (ext) {
      const c = await original(ext, deps, tried, failed);
      if (c) candidates.push(c);
    }
    if (short && !candidates.some((c) => c.source === 'arbeitsagentur')) {
      candidates.push({ source: 'kurztext', text: short.slice(0, MAX_TEXT), url: p.url });
    }
  } else {
    const c = await original(p.url, deps, tried, failed);
    if (c) candidates.push(c);
    if (p.link_url && p.link_url !== p.url && !c) {
      const d = await original(p.link_url, deps, tried, failed);
      if (d) candidates.push(d);
    }
  }
  return { candidates, ba, tried, originalUrl: candidates.some((c) => c.source === 'anzeige' || c.source === 'browser') ? null : failed[0] ?? null };
}
