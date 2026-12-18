/** Layout-Vorlage: Rollen der Absätze, Plausibilitätsprüfung und Längenbudget. */
import { checkFonts } from './fonts';
import type { Para, Where } from './ooxml';

export const ROLES = [
  'datum',
  'empfaenger_firma',
  'empfaenger_ansprechpartner',
  'empfaenger_adresse',
  'betreff',
  'anrede',
  'brieftext',
  'fix',
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  datum: 'Datum',
  empfaenger_firma: 'Empfänger: Firma',
  empfaenger_ansprechpartner: 'Empfänger: Ansprechpartner',
  empfaenger_adresse: 'Empfänger: Adresse',
  betreff: 'Betreff',
  anrede: 'Anrede',
  brieftext: 'Brieftext',
  fix: 'Bleibt wie es ist',
};

/** So wird die Vorlage gespeichert (application_docs.template). Keine XML-Knoten, nur Daten. */
export type TemplatePara = {
  id: string;
  label: string;
  where: Where;
  text: string;
  objects: number;
  images: number;
  role: Role;
};

export type Check = { level: 'fehler' | 'warnung' | 'hinweis'; text: string };

/** Grußformel am Briefende ("Mit freundlichen Grüßen", "Beste Grüße", "Kind regards" …). */
export const CLOSING = /^\s*((mit\s+)?((den\s+)?(freundlichen|besten|herzlichen|lieben|vielen|sonnigen|kollegialen)|beste|freundliche|herzliche|liebe|viele|schöne)\s+gr(ü|ue)(ß|ss)en?|(kind|best|warm|kindest)\s+regards|sincerely|yours\s+(sincerely|faithfully|truly))\b/i;

export function isClosing(text: string) {
  return CLOSING.test(text);
}

export function toTemplateParas(paras: Para[], roles: Record<string, Role>): TemplatePara[] {
  return paras.map((p) => ({
    id: p.id,
    label: p.label,
    where: p.where,
    text: p.text,
    objects: p.objects,
    images: p.images,
    role: roles[p.id] ?? 'fix',
  }));
}

/** Rollen, die ohne KI feststehen: leere Absätze, Absätze nur mit Bild, die Grußformel. */
export function fixedRoles(paras: Pick<Para, 'id' | 'text' | 'objects'>[]): Record<string, Role> {
  const out: Record<string, Role> = {};
  for (const p of paras) if (!p.text.trim() || isClosing(p.text)) out[p.id] = 'fix';
  return out;
}

/** Längenbudget: Zeichen des bisherigen Brieftexts. */
export function budgetChars(paras: TemplatePara[]): number {
  return paras.filter((p) => p.role === 'brieftext').reduce((n, p) => n + p.text.trim().length, 0);
}

export function closingText(paras: TemplatePara[]): string | null {
  return paras.find((p) => p.role === 'fix' && isClosing(p.text))?.text.trim() ?? null;
}

/** Plausibilitätsprüfung mit verständlichen Hinweisen. pages: Seiten der Vorlage (aus dem PDF oder docProps). */
export function checkTemplate(paras: TemplatePara[], opts: { pages: number | null; fonts: string[] }): Check[] {
  const out: Check[] = [];
  const body = paras.filter((p) => p.role === 'brieftext');
  const has = (r: Role) => paras.some((p) => p.role === r);
  if (!body.length) {
    out.push({ level: 'fehler', text: 'Kein Brieftext gefunden. Bitte markiere mindestens einen Absatz als „Brieftext“.' });
  }
  if (body.some((p) => p.where === 'tabelle' || p.where === 'textfeld')) {
    out.push({ level: 'warnung', text: 'Der Brieftext steht in einer Tabelle oder einem Textfeld. Längere Texte können dort abgeschnitten werden oder das Layout verschieben.' });
  }
  if (body.some((p) => p.where === 'kopfzeile' || p.where === 'fusszeile')) {
    out.push({ level: 'warnung', text: 'Ein Brieftext-Absatz liegt in der Kopf- oder Fußzeile. Das ist meist falsch zugeordnet.' });
  }
  if (body.some((p) => p.images > 0 || p.objects > 0)) {
    out.push({ level: 'warnung', text: 'An einem Brieftext-Absatz hängt ein Bild oder Objekt (z. B. die Unterschrift). Es bleibt erhalten, kann aber mit dem neuen Text verrutschen. Am sichersten steht die Unterschrift in einem eigenen Absatz unter der Grußformel.' });
  }
  if (opts.pages !== null && opts.pages > 1) {
    out.push({ level: 'warnung', text: `Dein Anschreiben 1 hat ${opts.pages} Seiten. Anschreiben sollten auf eine Seite passen; wir kürzen den Text, wenn nötig.` });
  }
  if (!has('datum')) out.push({ level: 'hinweis', text: 'Kein Datum gefunden. Das Datum wird dann nicht aktualisiert.' });
  if (!has('betreff')) out.push({ level: 'hinweis', text: 'Keine Betreffzeile gefunden. Es wird kein Betreff eingesetzt.' });
  if (!has('anrede')) out.push({ level: 'hinweis', text: 'Keine Anrede gefunden. Es wird keine Anrede eingesetzt.' });
  if (!has('empfaenger_firma')) out.push({ level: 'hinweis', text: 'Kein Empfänger (Firma) gefunden. Die Anschrift der Firma wird nicht eingesetzt.' });
  if (!closingText(paras)) out.push({ level: 'hinweis', text: 'Keine Grußformel erkannt (z. B. „Mit freundlichen Grüßen“). Bitte prüfe das Ende von Anschreiben 1.' });
  const fonts = checkFonts(opts.fonts);
  if (fonts.missing.length) {
    out.push({ level: 'hinweis', text: `Die Schrift ${fonts.missing.join(', ')} ist auf unserem PDF-Server nicht vorhanden. Das PDF kann daher leicht abweichen; die Word-Datei bleibt exakt.` });
  }
  return out;
}
