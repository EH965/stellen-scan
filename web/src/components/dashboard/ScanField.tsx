/** Punkteraster mit wandernder Scan-Linie und aufleuchtenden Treffern (rechte Seite der schwarzen Dashboard-Karten). */
export default function ScanField() {
  return (
    <svg className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[42%] sm:block" viewBox="0 0 320 160" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      {Array.from({ length: 13 }, (_, c) =>
        Array.from({ length: 7 }, (_, r) => {
          const hit = (c * 7 + r) % 11 === 3;
          return <circle key={`${c}-${r}`} cx={20 + c * 24} cy={10 + r * 24} r={hit ? 3.5 : 1.3} className={hit ? 'cta-hit fill-silver' : 'fill-ink-subtle'} style={hit ? { animationDelay: `${(c * 180) % 2600}ms` } : undefined} />;
        }),
      )}
      <rect className="cta-sweep" x="0" y="0" width="56" height="160" fill="url(#cta-sweep)" />
      <defs>
        <linearGradient id="cta-sweep" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#c9ced4" stopOpacity="0" />
          <stop offset="0.8" stopColor="#c9ced4" stopOpacity="0.22" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.55" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Pulsierender Punkt vor dem Status der Karte. */
export function LivePing() {
  return (
    <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
      <span className="cta-ping absolute inline-flex h-full w-full rounded-full bg-silver" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-ink-inverse" />
    </span>
  );
}
