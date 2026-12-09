import { ImageResponse } from 'next/og';
import { BrandMark } from '@/lib/brand-mark';

export const size = { width: 64, height: 64 };
export const contentType = 'image/png';

/** Favicon wie das Logo im Kopf: schwarze Lupe im Rahmen. Weißer Grund, damit es auch auf dunklen Tabs sichtbar bleibt. */
export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#ffffff', borderRadius: 14 }}>
        <BrandMark size={56} color="#0b0c0e" />
      </div>
    ),
    size,
  );
}
