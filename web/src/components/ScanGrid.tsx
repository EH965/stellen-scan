// Das Erkennungsmotiv: Punkteraster im 24px-Abstand, gefundene Stellen in Silber, vier Rahmenecken.
const HITS = new Set(['8,7', '10,9', '13,8', '15,12', '11,13', '9,11', '16,7']);

export default function ScanGrid({ className = '' }: { className?: string }) {
  const dots = [];
  for (let c = 2; c < 23; c++) {
    for (let r = 1; r < 21; r++) {
      const hit = HITS.has(`${c},${r}`);
      dots.push(<circle key={`${c}-${r}`} cx={c * 24} cy={r * 24} r={hit ? 5 : 1.5} className={hit ? 'fill-silver' : 'fill-ink-subtle'} />);
    }
  }
  return (
    <svg viewBox="0 0 560 520" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" className={className}>
      {dots}
      <path d="M196 132h-28v28 M388 132h28v28 M416 332v28h-28 M196 360h-28v-28" className="fill-none stroke-silver" strokeWidth={2} />
    </svg>
  );
}
