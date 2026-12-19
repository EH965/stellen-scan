import { ImageResponse } from 'next/og';
import { BrandMark } from '@/lib/brand-mark';

export const size = { width: 96, height: 96 };
export const contentType = 'image/png';

/** Favicon (96 px: Google zeigt in den Suchergebnissen Icons ab 48 px am liebsten in Vielfachen davon) wie das Logo im Kopf: Lupe im Rahmen im dunkelblauen Markenverlauf. Weißer Grund, damit es auch auf dunklen Tabs sichtbar bleibt. */
export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#ffffff', borderRadius: 21 }}>
        <BrandMark size={84} />
      </div>
    ),
    size,
  );
}
