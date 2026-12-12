import { ImageResponse } from 'next/og';
import { BrandMark } from '@/lib/brand-mark';

export const alt = 'Stellen-Scan – Neue Stellen kommen zu dir';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// Vorschaubild für Links in WhatsApp, LinkedIn, Slack usw.: schwarz, silbernes Punkteraster, Claim
export default function OpengraphImage() {
  const dots = [];
  for (let c = 0; c < 14; c++) {
    for (let r = 0; r < 14; r++) {
      const hit = (c * 14 + r) % 17 === 5;
      dots.push(
        <div key={`${c}-${r}`} style={{ position: 'absolute', left: 760 + c * 34, top: 60 + r * 38, width: hit ? 12 : 4, height: hit ? 12 : 4, borderRadius: 99, background: hit ? '#ffd84d' : '#4b5058' }} />,
      );
    }
  }
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', backgroundImage: 'linear-gradient(135deg, #0a1428 0%, #132a52 55%, #1f3a68 100%)', padding: 72, position: 'relative', fontFamily: 'sans-serif' }}>
        {dots}
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ width: 72, height: 72, borderRadius: 16, background: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <BrandMark size={44} gradientId="og-mark" />
          </div>
          <div style={{ fontSize: 40, fontWeight: 700, color: '#ffffff' }}>Stellen-Scan</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 720 }}>
          <div style={{ fontSize: 72, fontWeight: 700, color: '#ffffff', lineHeight: 1.05 }}>Neue Stellen kommen zu dir</div>
          <div style={{ marginTop: 28, fontSize: 30, color: '#c7d3ea', lineHeight: 1.35 }}>
            Wir finden die Firmen, die zu deinem Profil passen, und schicken dir neue Stellen per Mail.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
