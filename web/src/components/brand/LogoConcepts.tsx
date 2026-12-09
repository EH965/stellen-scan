/**
 * Logo-Entwürfe für Stellen-Scan (nur für die Vorschau /vorschau/logos).
 * Alle auf einem 32er-Raster, Strich 2.25, damit sie neben dem bisherigen Zeichen vergleichbar sind.
 * Gelb (#F5B800) ist die neue Akzentfarbe: derselbe Ton wie das gefüllte Merk-Symbol in der Stellenliste.
 */
export const ACCENT = '#F5B800';

type MarkProps = { size?: number; fg?: string; accent?: string };

/** Ecken des Scan-Rahmens; `skip` lässt eine Ecke weg (z. B. wenn dort der Griff der Lupe herausläuft). */
function Corners({ fg, skip }: { fg: string; skip?: 'br' }) {
  return (
    <g stroke={fg} strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d="M4 10V7a3 3 0 0 1 3-3h3" />
      <path d="M22 4h3a3 3 0 0 1 3 3v3" />
      {skip !== 'br' && <path d="M28 22v3a3 3 0 0 1-3 3h-3" />}
      <path d="M10 28H7a3 3 0 0 1-3-3v-3" />
    </g>
  );
}

function Svg({ size = 32, children, label }: { size?: number; children: React.ReactNode; label: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label={label}>
      {children}
    </svg>
  );
}

/** A · Treffer: die Lupe hat etwas gefunden, ein gelber Punkt in der Linse. */
export function MarkTreffer({ size, fg = '#fff', accent = ACCENT }: MarkProps) {
  return (
    <Svg size={size} label="Treffer">
      <Corners fg={fg} />
      <circle cx="14.5" cy="14.5" r="5.75" stroke={fg} strokeWidth={2.25} fill="none" />
      <path d="M18.8 18.8 22.5 22.5" stroke={fg} strokeWidth={2.75} strokeLinecap="round" />
      <circle cx="14.5" cy="14.5" r="2.25" fill={accent} />
    </Svg>
  );
}

/** B · Scan-Linie: eine Linie läuft durch den Rahmen, in der Linse leuchtet sie auf. */
export function MarkScanLinie({ size, fg = '#fff', accent = ACCENT }: MarkProps) {
  return (
    <Svg size={size} label="Scan-Linie">
      <Corners fg={fg} />
      <path d="M8 14.5h3.2M17.8 14.5H24" stroke={fg} strokeWidth={1.5} strokeLinecap="round" opacity={0.45} />
      <path d="M11.2 14.5h6.6" stroke={accent} strokeWidth={2.25} strokeLinecap="round" />
      <circle cx="14.5" cy="14.5" r="5.75" stroke={fg} strokeWidth={2.25} fill="none" />
      <path d="M18.8 18.8 22.5 22.5" stroke={fg} strokeWidth={2.75} strokeLinecap="round" />
    </Svg>
  );
}

/** C · Raster: viele Firmen als Punkte, die Lupe hat einen davon im Blick (wie das Punkteraster im Dashboard). */
export function MarkRaster({ size, fg = '#fff', accent = ACCENT }: MarkProps) {
  const dots = [9, 16, 23].flatMap((y) => [9, 16, 23].map((x) => [x, y] as const));
  return (
    <Svg size={size} label="Raster">
      <Corners fg={fg} />
      {dots.map(([x, y]) => (x === 16 && y === 16 ? null : <circle key={`${x}-${y}`} cx={x} cy={y} r={1.35} fill={fg} opacity={0.5} />))}
      <circle cx="16" cy="16" r="4.6" stroke={fg} strokeWidth={2} fill="none" />
      <circle cx="16" cy="16" r="1.9" fill={accent} />
      <path d="M19.4 19.4 22.6 22.6" stroke={fg} strokeWidth={2.5} strokeLinecap="round" />
    </Svg>
  );
}

/** D · Anzeige: Zeilen einer Stellenanzeige, die Lupe hebt eine davon hervor. */
export function MarkAnzeige({ size, fg = '#fff', accent = ACCENT }: MarkProps) {
  return (
    <Svg size={size} label="Anzeige">
      <Corners fg={fg} />
      <g stroke={fg} strokeWidth={2} strokeLinecap="round" opacity={0.5}>
        <path d="M9 10h14" />
        <path d="M9 22h8" />
      </g>
      <path d="M9 16h3.4" stroke={fg} strokeWidth={2} strokeLinecap="round" opacity={0.5} />
      <path d="M15.4 16h6" stroke={accent} strokeWidth={2.5} strokeLinecap="round" />
      <circle cx="18.4" cy="16" r="4.9" stroke={fg} strokeWidth={2} fill="none" />
      <path d="M22 19.6 25 22.6" stroke={fg} strokeWidth={2.5} strokeLinecap="round" />
    </Svg>
  );
}

/** E · Durchbruch: der Griff der Lupe ersetzt die untere rechte Ecke und führt aus dem Rahmen heraus. */
export function MarkDurchbruch({ size, fg = '#fff', accent = ACCENT }: MarkProps) {
  return (
    <Svg size={size} label="Durchbruch">
      <Corners fg={fg} skip="br" />
      <circle cx="14" cy="14" r="6.5" stroke={fg} strokeWidth={2.25} fill="none" />
      <path d="M18.8 18.8 27 27" stroke={fg} strokeWidth={3} strokeLinecap="round" />
      <path d="M11.2 11.6a3.6 3.6 0 0 1 3.4-2.1" stroke={accent} strokeWidth={2} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

/** F · Fokus: Linse als Sucher mit vier Marken, in der Mitte der gelbe Treffer. Ohne Griff, sehr kompakt. */
export function MarkFokus({ size, fg = '#fff', accent = ACCENT }: MarkProps) {
  return (
    <Svg size={size} label="Fokus">
      <Corners fg={fg} />
      <circle cx="16" cy="16" r="6.5" stroke={fg} strokeWidth={2.25} fill="none" />
      <g stroke={fg} strokeWidth={2} strokeLinecap="round">
        <path d="M16 7.5v2.2M16 22.3v2.2M7.5 16h2.2M22.3 16h2.2" />
      </g>
      <circle cx="16" cy="16" r="2.4" fill={accent} />
    </Svg>
  );
}

export const MARKS = [
  { key: 'A', name: 'Treffer', note: 'Die Lupe hat etwas gefunden. Nah am bisherigen Zeichen, aber mit einem klaren Punkt, der hängen bleibt.', Mark: MarkTreffer },
  { key: 'B', name: 'Scan-Linie', note: 'Die Linie aus der Dashboard-Animation läuft durch den Rahmen und leuchtet in der Linse auf.', Mark: MarkScanLinie },
  { key: 'C', name: 'Raster', note: 'Neun Punkte für viele Firmen, eine davon im Blick. Passt zum Punkteraster der schwarzen Karten.', Mark: MarkRaster },
  { key: 'D', name: 'Anzeige', note: 'Zeilen einer Stellenanzeige, die Lupe hebt die passende hervor. Erklärt das Produkt am direktesten.', Mark: MarkAnzeige },
  { key: 'E', name: 'Durchbruch', note: 'Der Griff ersetzt eine Ecke und führt aus dem Rahmen heraus. Eigenständigste Form, ohne Füllpunkt.', Mark: MarkDurchbruch },
  { key: 'F', name: 'Fokus', note: 'Sucher statt Lupe, ohne Griff. Am ruhigsten und auch als Favicon in 16 Pixeln klar.', Mark: MarkFokus },
] as const;

/** Schachtel wie im bisherigen Logo: schwarzes Quadrat mit runden Ecken, Zeichen hell. */
export function Tile({ children, size = 40, dark = true }: { children: React.ReactNode; size?: number; dark?: boolean }) {
  return (
    <span className="inline-flex items-center justify-center" style={{ width: size, height: size, borderRadius: size * 0.24, background: dark ? '#0B0C0E' : '#FFFFFF', boxShadow: dark ? undefined : 'inset 0 0 0 1px #D9DCE0' }}>
      {children}
    </span>
  );
}

/** Schriftzug-Varianten. */
export function Wordmark({ variant, inverse = false }: { variant: 1 | 2 | 3 | 4; inverse?: boolean }) {
  const ink = inverse ? '#FFFFFF' : '#0B0C0E';
  const muted = inverse ? '#A9AEB6' : '#646A73';
  if (variant === 1) return <span style={{ color: ink }} className="text-xl font-bold tracking-tight">Stellen-Scan</span>;
  if (variant === 2) {
    return (
      <span className="text-xl tracking-tight" style={{ color: ink }}>
        <span className="font-extrabold">Stellen</span><span className="font-normal" style={{ color: muted }}>scan</span>
      </span>
    );
  }
  if (variant === 3) {
    return (
      <span className="text-xl font-extrabold tracking-[-0.04em]" style={{ color: ink }}>
        stellenscan<span style={{ color: ACCENT }}>.</span>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-2 text-[13px] font-bold tracking-[0.22em]" style={{ color: ink }}>
      STELLEN<span className="inline-block h-[2px] w-4 rounded" style={{ background: ACCENT }} />SCAN
    </span>
  );
}

export const WORDMARKS = [
  { v: 1 as const, name: 'Wie bisher', note: 'Inter fett mit Bindestrich.' },
  { v: 2 as const, name: 'Stellen + scan', note: 'Zusammengeschrieben, „scan“ leichter und grau: liest sich als ein Wort, betont „Stellen“.' },
  { v: 3 as const, name: 'klein mit Punkt', note: 'Alles klein, eng gesetzt, gelber Punkt am Ende: modern, wie viele Start-ups.' },
  { v: 4 as const, name: 'Versalien', note: 'Gesperrte Großbuchstaben, gelber Strich statt Bindestrich: ruhig, eher technisch.' },
];
