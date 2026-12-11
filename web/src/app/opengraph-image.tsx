import { ImageResponse } from 'next/og';
import { BrandMark } from '@/lib/brand-mark';

export const alt = 'Stellen-Scan – Die Firmen in deiner Nähe, die du noch nicht kennst';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// Vorschaubild für Links in WhatsApp, LinkedIn, Slack usw.: schwarz, silbernes Punkteraster, Claim
export default function OpengraphImage() {
  const dots = [];
  for (let c = 0; c < 14; c++) {
    for (let r = 0; r < 14; r++) {
      const hit = (c * 14 + r) % 17 === 5;
      dots.push(
        <div key={`${c}-${r}`} style={{ position: 'absolute', left: 760 + c * 34, top: 60 + r * 38, width: hit ? 12 : 4, height: hit ? 12 : 4, borderRadius: 99, background: hit ? '#c9ced4' : '#4b5058' }} />,
      );
    }
  }
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: '#0b0c0e', padding: 72, position: 'relative', fontFamily: 'sans-serif' }}>
        {dots}
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ width: 72, height: 72, borderRadius: 16, background: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <BrandMark size={44} color="#0b0c0e" />
          </div>
          <div style={{ fontSize: 40, fontWeight: 700, color: '#ffffff' }}>Stellen-Scan</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 900 }}>
          <div style={{ fontSize: 64, fontWeight: 700, color: '#ffffff', lineHeight: 1.08 }}>Die Firmen in deiner Nähe, die du noch nicht kennst</div>
          <div style={{ marginTop: 28, fontSize: 30, color: '#b9bfc7', lineHeight: 1.35 }}>
            Auch die kleinen und mittleren, die kaum in Jobportalen inserieren, mit ihren offenen Stellen.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
