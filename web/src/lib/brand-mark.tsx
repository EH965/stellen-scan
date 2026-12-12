/**
 * Zeichen von Stellen-Scan (Lupe im Scan-Rahmen) für Logo, Icon und Vorschaubild.
 * Ohne color: im Markenverlauf (dunkles Blau, wie der Hero). gradientId muss je Seite eindeutig sein.
 */
export function BrandMark({ size, color, gradientId = 'ss-brand' }: { size: number; color?: string; gradientId?: string }) {
  const stroke = color ?? `url(#${gradientId})`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {!color && (
        <defs>
          <linearGradient id={gradientId} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#0a1428" />
            <stop offset="0.55" stopColor="#1f3a68" />
            <stop offset="1" stopColor="#3a64b0" />
          </linearGradient>
        </defs>
      )}
      <path d="M3 7V5a2 2 0 0 1 2-2h2" />
      <path d="M17 3h2a2 2 0 0 1 2 2v2" />
      <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
      <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
      <circle cx="12" cy="12" r="3" />
      <path d="m16 16-1.9-1.9" />
    </svg>
  );
}
