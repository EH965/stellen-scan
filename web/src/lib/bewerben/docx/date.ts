/** Heutiges Datum im Format der Vorlage: "München, 3. März 2026" bleibt "München, 17. Dezember 2026",
 *  "03.03.26" wird "17.12.26". Ort und Wörter davor und danach bleiben stehen. */

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export type Ymd = { y: number; m: number; d: number };

/** Heute in Deutschland (Server laufen in UTC). */
export function todayBerlin(now = new Date()): Ymd {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get('year'), m: get('month'), d: get('day') };
}

const pad = (n: number, like: string) => (like.length >= 2 ? String(n).padStart(2, '0') : String(n));
const yearLike = (y: number, like: string) => (like.length === 2 ? String(y % 100).padStart(2, '0') : String(y));
const GERMAN = new RegExp(`(\\d{1,2})\\.(\\s*)(${MONATE.join('|')}|Maerz|Jan\\.|Feb\\.|Aug\\.|Sept?\\.|Okt\\.|Nov\\.|Dez\\.)(\\s+)(\\d{4})`, 'i');
const ENGLISH_MDY = new RegExp(`(${MONTHS.join('|')})(\\s+)(\\d{1,2})(st|nd|rd|th)?(,?\\s*)(\\d{4})`, 'i');
const ENGLISH_DMY = new RegExp(`(\\d{1,2})(st|nd|rd|th)?(\\s+)(${MONTHS.join('|')})(,?\\s+)(\\d{4})`, 'i');
const NUMERIC = /(\d{1,2})([./])(\d{1,2})\2(\d{4}|\d{2})(?!\d)/;
const ISO = /(\d{4})-(\d{2})-(\d{2})/;

function ordinal(d: number) {
  if (d % 100 >= 11 && d % 100 <= 13) return 'th';
  return ['th', 'st', 'nd', 'rd'][d % 10] ?? 'th';
}

/** lang: Sprache des Anschreibens. "en" in einer deutschen Vorlage: ausgeschriebene deutsche Daten werden englisch
 *  ("18 December 2026"), ein "den" davor fällt weg. "de" in einer englischen Vorlage: englische Daten werden deutsch
 *  ("18. Dezember 2026"). Zahlendaten bleiben wie sie sind; ohne lang bleibt die Sprache der Vorlage. */
export function dateLikeTemplate(template: string, t: Ymd = todayBerlin(), lang?: 'de' | 'en'): string {
  let m = template.match(GERMAN);
  if (m && lang === 'en') return template.replace(/\bden\s+(?=\d)/i, '').replace(GERMAN, `${t.d} ${MONTHS[t.m - 1]} ${t.y}`);
  if (m) {
    const short = m[3].endsWith('.');
    const month = short ? `${MONATE[t.m - 1].slice(0, 3)}.` : MONATE[t.m - 1];
    return template.replace(GERMAN, `${pad(t.d, m[1])}.${m[2]}${month}${m[4]}${t.y}`);
  }
  const german = `${t.d}. ${MONATE[t.m - 1]} ${t.y}`;
  m = template.match(ENGLISH_MDY);
  if (m && lang === 'de') return template.replace(ENGLISH_MDY, german);
  if (m) return template.replace(ENGLISH_MDY, `${MONTHS[t.m - 1]}${m[2]}${t.d}${m[4] ? ordinal(t.d) : ''}${m[5]}${t.y}`);
  m = template.match(ENGLISH_DMY);
  if (m && lang === 'de') return template.replace(ENGLISH_DMY, german);
  if (m) return template.replace(ENGLISH_DMY, `${t.d}${m[2] ? ordinal(t.d) : ''}${m[3]}${MONTHS[t.m - 1]}${m[5]}${t.y}`);
  m = template.match(ISO);
  if (m) return template.replace(ISO, `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`);
  m = template.match(NUMERIC);
  if (m) return template.replace(NUMERIC, `${pad(t.d, m[1])}${m[2]}${pad(t.m, m[3])}${m[2]}${yearLike(t.y, m[4])}`);
  // Kein Datum erkannt ("München, den"): Datum anhängen, sonst nur das Datum
  const long = lang === 'en' ? `${t.d} ${MONTHS[t.m - 1]} ${t.y}` : german;
  const base = lang === 'en' ? template.replace(/,?\s*\bden\s*$/i, ',').replace(/\s+$/, '') : template.replace(/\s+$/, '');
  return /[A-Za-zÄÖÜäöüß].*(,|\bden)$/.test(base) ? `${base} ${long}` : long;
}
