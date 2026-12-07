const rtf = new Intl.RelativeTimeFormat('de', { numeric: 'auto' });

export function relativeDay(value: string | null | undefined) {
  if (!value) return 'Datum unbekannt';
  const d = new Date(value);
  const days = Math.round((startOfDay(d) - startOfDay(new Date())) / 86_400_000);
  if (days < -30) return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
  return rtf.format(days, 'day');
}

/** Ganze Tage seit einem Datum (0 = heute); null ohne Datum. */
export function daysSince(value: string | null | undefined) {
  if (!value) return null;
  return Math.round((startOfDay(new Date()) - startOfDay(new Date(value))) / 86_400_000);
}

/** Stellen gelten höchstens 30 Tage nach Veröffentlichung als neu (wie im Scan, NEW_DAYS). */
export const NEW_DAYS = 30;

export function dateTime(value: string | null | undefined) {
  if (!value) return '–';
  return new Date(value).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function initials(name: string) {
  const words = name.replace(/\b(gmbh|ag|se|kg|co|mbh|& co\.?)\b/gi, '').split(/[\s\-.&]+/).filter(Boolean);
  return ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? words[0]?.[1] ?? '')).toUpperCase();
}

export function splitTerms(value: FormDataEntryValue | null) {
  return String(value ?? '')
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
}
