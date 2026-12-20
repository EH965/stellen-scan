/** Punkteraster mit wandernder Scan-Linie und aufleuchtenden Treffern (rechte Seite der dunklen Dashboard-Karten).
 *  Die Scan-Linie ist ein eigenes HTML-Element mit weichen Kanten, das per transform auf der Grafikkarte wandert: im
 *  SVG bewegt, hinterließ ihre harte weiße Kante bei 125/150 % Bildschirmskalierung helle Streifen. Das Raster läuft
 *  zum Text hin aus, statt mit einer halben Punktspalte abzuschneiden. */
export default function ScanField() {
  const fade = 'linear-gradient(90deg, transparent 0%, #000 30%)';
  return (
    <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[42%] overflow-hidden sm:block" style={{ maskImage: fade, WebkitMaskImage: fade }} aria-hidden="true">
      <svg className="h-full w-full" viewBox="0 0 320 160" preserveAspectRatio="xMaxYMid slice">
        {Array.from({ length: 13 }, (_, c) =>
          Array.from({ length: 7 }, (_, r) => {
            const hit = (c * 7 + r) % 11 === 3;
            return <circle key={`${c}-${r}`} cx={20 + c * 24} cy={10 + r * 24} r={hit ? 3.5 : 1.3} className={hit ? 'cta-hit fill-silver' : 'fill-ink-subtle'} style={hit ? { animationDelay: `${(c * 180) % 2600}ms` } : undefined} />;
          }),
        )}
      </svg>
      <div className="cta-sweep absolute inset-y-0 left-0 w-[18%]" />
    </div>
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
