import 'server-only';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/** Private, lokale und reservierte Adressen: dorthin ruft der Server nie etwas ab. */
function isPrivate(ip: string) {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v.startsWith('::ffff:')) return isPrivate(v.slice(7));
    return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
  }
  const [a, b] = ip.split('.').map(Number);
  return (
    a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  );
}

async function allowed(url: URL) {
  if (!['http:', 'https:'].includes(url.protocol)) return false;
  try {
    const addrs = await lookup(url.hostname, { all: true });
    return addrs.length > 0 && addrs.every((a) => !isPrivate(a.address));
  } catch {
    return false;
  }
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

/** Öffentliche Adresse abrufen; Weiterleitungen werden einzeln geprüft. */
export async function fetchPublic(input: string, init: { timeoutMs?: number; accept?: string } = {}) {
  let url = new URL(input);
  for (let hop = 0; hop < 4; hop++) {
    if (!(await allowed(url))) throw new Error('Adresse nicht erlaubt');
    const res = await fetch(url, {
      redirect: 'manual',
      headers: { 'User-Agent': UA, 'Accept-Language': 'de-DE,de;q=0.9', ...(init.accept ? { Accept: init.accept } : {}) },
      signal: AbortSignal.timeout(init.timeoutMs ?? 12_000),
    });
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc) {
      url = new URL(loc, url);
      continue;
    }
    return { res, url: url.toString() };
  }
  throw new Error('Zu viele Weiterleitungen');
}

const JOB_WORDS = /stellen|stellenangebot|jobs?\b|karriere|bewerb|position|career|vacanc|\(m\/w\/d\)|\(w\/m\/d\)|\(m\/f\/d\)/i;

/** Karriereseite prüfen: erreichbar? Ergebnis wie im Crawler (scan/discover.py check_careers). */
export async function checkCareersPage(input: string): Promise<{ ok: boolean; note: string | null; url: string }> {
  try {
    const { res, url } = await fetchPublic(input, { timeoutMs: 15_000, accept: 'text/html' });
    if ([401, 403, 429].includes(res.status)) return { ok: true, note: 'Seite schützt sich vor Abrufen, wird im Browser gelesen', url };
    if (res.status >= 400) return { ok: false, note: `Seite nicht erreichbar (HTTP ${res.status})`, url };
    const text = (await res.text()).slice(0, 300_000);
    return { ok: true, note: JOB_WORDS.test(text) ? null : 'Seite erreichbar, Stellen werden im Browser gesucht', url };
  } catch (e) {
    const msg = e instanceof Error && e.message === 'Adresse nicht erlaubt' ? 'Adresse nicht erlaubt' : 'Seite nicht erreichbar';
    return { ok: false, note: msg, url: input };
  }
}
