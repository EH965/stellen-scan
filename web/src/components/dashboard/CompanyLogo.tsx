'use client';

import { useEffect, useRef, useState } from 'react';
import { Building2 } from 'lucide-react';

/**
 * Firmenlogo über /api/logo (eigener Server). Gibt es keins, steht ein neutrales Gebäude-Symbol da.
 * id: employers.id; ohne id (Firma unbekannt) gleich das Symbol.
 */
export default function CompanyLogo({ id, hasLogo, size = 'md' }: { id: string | null; hasLogo: boolean; size?: 'md' | 'lg' }) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const box = size === 'lg' ? 'h-10 w-10 rounded-lg' : 'h-9 w-9 rounded-md';
  const showImage = Boolean(id) && hasLogo && !failed;

  // Schlug das Bild schon fehl, bevor React die Seite übernommen hat, kam onError nie an
  useEffect(() => {
    const el = img.current;
    if (el?.complete && el.naturalWidth === 0) setFailed(true);
  }, []);

  return (
    <span className={`flex flex-shrink-0 items-center justify-center overflow-hidden border border-line ${box} ${showImage ? 'bg-white' : 'bg-surface-muted'}`} aria-hidden="true">
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={img} src={`/api/logo/${id}`} alt="" width={40} height={40} loading="lazy" className="h-full w-full object-contain p-1" onError={() => setFailed(true)} />
      ) : (
        <Building2 className={size === 'lg' ? 'h-5 w-5 text-ink-subtle' : 'h-4 w-4 text-ink-subtle'} strokeWidth={1.75} />
      )}
    </span>
  );
}
