/** Nur interne Pfade als Weiterleitungsziel zulassen. */
export function safeNext(next: string | null | undefined, fallback = '/dashboard') {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : fallback;
}
