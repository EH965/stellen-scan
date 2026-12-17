/** Text aus hochgeladenen Unterlagen: PDF, Word (docx) oder Text. Altes Word (.doc) kann nicht gelesen werden. */
import { extractText, getDocumentProxy } from 'unpdf';
import { Docx } from './docx/ooxml';

export const MAX_TEXT = 20_000; // Zeichen je Unterlage: reicht für mehrseitige Lebensläufe

function tidy(text: string) {
  return text
    .replace(/\r/g, '')
    .replace(/[ \t ]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT);
}

/** null: Datei ohne lesbaren Text (z. B. eingescanntes PDF, .doc). */
export async function documentText(bytes: Uint8Array, filename: string): Promise<string | null> {
  const ext = filename.toLowerCase().split('.').pop();
  try {
    if (ext === 'pdf') {
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      const { text } = await extractText(pdf, { mergePages: true });
      const t = tidy(Array.isArray(text) ? text.join('\n') : text);
      return t.length >= 50 ? t : null;
    }
    if (ext === 'docx') {
      const t = tidy((await Docx.load(bytes)).plainText());
      return t.length >= 50 ? t : null;
    }
    if (ext === 'txt') {
      const t = tidy(new TextDecoder('utf-8').decode(bytes));
      return t.length >= 50 ? t : null;
    }
  } catch {
    return null;
  }
  return null;
}

/** Anzahl Seiten eines PDF. */
export async function pdfPages(pdf: Uint8Array): Promise<number> {
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  return doc.numPages;
}

/** Text eines PDF (z. B. einer im Browser gedruckten Anzeige). */
export async function pdfText(pdf: Uint8Array): Promise<string> {
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const { text } = await extractText(doc, { mergePages: true });
  return tidy(Array.isArray(text) ? text.join('\n') : text);
}
