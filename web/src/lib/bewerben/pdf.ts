import 'server-only';
/**
 * PDF-Dienst: Gotenberg (LibreOffice und Chromium im Docker-Container, siehe pdf-dienst/README.md).
 * PDF_DIENST_URL z. B. http://localhost:3001; optional PDF_DIENST_USER / PDF_DIENST_PASSWORT (Basic Auth).
 */
import { pdfText } from './extract';

export function pdfServiceUrl() {
  return (process.env.PDF_DIENST_URL || '').replace(/\/$/, '') || null;
}

function headers(): Record<string, string> {
  const u = process.env.PDF_DIENST_USER;
  const p = process.env.PDF_DIENST_PASSWORT;
  return u && p ? { Authorization: `Basic ${Buffer.from(`${u}:${p}`).toString('base64')}` } : {};
}

/** Word -> PDF mit LibreOffice. Wirft, wenn der Dienst fehlt oder scheitert. */
export async function docxToPdf(docx: Uint8Array, timeoutMs = 45_000): Promise<Uint8Array> {
  const base = pdfServiceUrl();
  if (!base) throw new Error('PDF-Dienst nicht eingerichtet (PDF_DIENST_URL fehlt)');
  const form = new FormData();
  form.append('files', new Blob([docx as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'anschreiben.docx');
  const res = await fetch(`${base}/forms/libreoffice/convert`, { method: 'POST', body: form, headers: headers(), signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`PDF-Dienst: HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

/** Seite im echten Browser (Chromium) öffnen, als PDF drucken und den Text auslesen. Für Anzeigen, die nur per
 *  JavaScript laden. null, wenn der Dienst fehlt oder die Seite nicht lädt. */
export async function renderPageText(url: string, timeoutMs = 30_000): Promise<string | null> {
  const base = pdfServiceUrl();
  if (!base || !/^https?:\/\//.test(url)) return null;
  const form = new FormData();
  form.append('url', url);
  form.append('waitDelay', '2s');
  form.append('skipNetworkIdleEvent', 'false');
  const res = await fetch(`${base}/forms/chromium/convert/url`, { method: 'POST', body: form, headers: headers(), signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) return null;
  return pdfText(new Uint8Array(await res.arrayBuffer()));
}

export async function pdfServiceUp(): Promise<boolean> {
  const base = pdfServiceUrl();
  if (!base) return false;
  try {
    const res = await fetch(`${base}/health`, { headers: headers(), signal: AbortSignal.timeout(5000) });
    return res.ok;
  } catch {
    return false;
  }
}
