/** Unterlagen im privaten Speicher "unterlagen": Ordner je Nutzer, darin lebenslauf/ und anschreiben/.
 *  Kein Zugriff aus dem Browser; nur der Server liest und schreibt nach Prüfung des Nutzers. */
export const BUCKET = 'unterlagen';
export const DOC_KINDS = ['lebenslauf', 'anschreiben'] as const;
export type DocKind = (typeof DOC_KINDS)[number];
export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_LETTERS = 10;

/** Anzeigename aus dem gespeicherten Namen (ohne vorangestellten Zeitstempel). */
export function displayName(stored: string) {
  return stored.replace(/^\d{10,}-/, '');
}
