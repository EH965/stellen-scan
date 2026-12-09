import { ImageResponse } from 'next/og';
import { BrandMark } from '@/lib/brand-mark';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** Symbol für den Home-Bildschirm (iOS rundet die Ecken selbst.): schwarze Lupe im Rahmen auf Weiß, wie das Logo. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#ffffff' }}>
        <BrandMark size={128} color="#0b0c0e" />
      </div>
    ),
    size,
  );
}
