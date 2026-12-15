import { ImageResponse } from 'next/og';
import { BrandMark } from '@/lib/brand-mark';
import { MusterAerospaceLogo, NordringRoboticsLogo } from '@/components/SampleLogos';

const size = { width: 1200, height: 630 };

// Bauplan des Vorschaubilds für WhatsApp, LinkedIn, Slack usw. (app/opengraph-image.png): wie der Hero der Startseite
// (Hintergrund, Schrift Inter, Überschrift mit Verlauf, Handy mit Posteingang). Die Firmen im Handy sind erfunden.
// Ausgeliefert wird die fertige PNG-Datei, auf 256 Farben verkleinert (WhatsApp zeigt nur Bilder bis etwa 300 KB):
//   curl -o og.png http://localhost:3000/vorschau/og-bild
//   node -e "require('sharp')('og.png').png({palette:true,colors:256,dither:1,compressionLevel:9,effort:10}).toFile('src/app/opengraph-image.png')"


const jobs = [
  { title: 'Konstrukteur Strukturbauteile', company: 'Muster Aerospace', place: 'Ottobrunn', logo: 'muster' },
  { title: 'Entwicklungsingenieur Leichtbau', company: 'Nordring Robotics', place: 'Holzkirchen', logo: 'nordring' },
  { title: 'Projektingenieur Prüfstände', company: 'Alpenwerk Antriebe', place: 'Garching', logo: 'AW', color: '#0f7a5a' },
  { title: 'Werkstudent Simulation (FEM)', company: 'Isarlicht Optics', place: 'München', logo: 'IO', color: '#c2410c' },
];

/** Inter als TTF von Google Fonts (das Bild entsteht beim Build); ohne Netz die eingebaute Schrift. */
async function inter(weight: number): Promise<ArrayBuffer | null> {
  try {
    const css = await (
      await fetch(`https://fonts.googleapis.com/css2?family=Inter:wght@${weight}`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 6.1)' } })
    ).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null;
  }
}

function Logo({ job }: { job: (typeof jobs)[number] }) {
  if (job.logo === 'muster') return <MusterAerospaceLogo size={34} />;
  if (job.logo === 'nordring') return <NordringRoboticsLogo size={34} />;
  return (
    <div style={{ width: 34, height: 34, borderRadius: 8, background: job.color, color: '#fff', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {job.logo}
    </div>
  );
}

export async function GET() {
  const [regular, bold] = await Promise.all([inter(400), inter(700)]);
  const fonts = [
    ...(regular ? [{ name: 'Inter', data: regular, weight: 400 as const, style: 'normal' as const }] : []),
    ...(bold ? [{ name: 'Inter', data: bold, weight: 700 as const, style: 'normal' as const }] : []),
  ];
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          position: 'relative',
          fontFamily: fonts.length ? 'Inter' : 'sans-serif',
          backgroundImage:
            'radial-gradient(circle at 85% 15%, rgba(96, 150, 255, 0.4), transparent 45%), radial-gradient(circle at 5% 110%, rgba(255, 200, 40, 0.2), transparent 40%), linear-gradient(135deg, #0a1428 0%, #132a52 55%, #1f3a68 100%)',
        }}
      >

        {/* Text links */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '64px 0 64px 72px', width: 760 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <div style={{ width: 64, height: 64, borderRadius: 14, background: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <BrandMark size={40} gradientId="og-mark" />
            </div>
            <div style={{ fontSize: 36, fontWeight: 700, color: '#ffffff' }}>Stellen-Scan</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: 3.5, color: '#ffd84d' }}>JOBSUCHE OHNE SUCHEN</div>
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: 18, fontSize: 80, fontWeight: 700, lineHeight: 1.04, letterSpacing: -2, color: '#ffffff' }}>
              <span>Neue Stellen</span>
              <span style={{ backgroundImage: 'linear-gradient(90deg, #ffffff 0%, #9fc1ff 55%, #ffd84d 100%)', backgroundClip: 'text', color: 'transparent' }}>kommen zu dir</span>
            </div>
            <div style={{ marginTop: 26, fontSize: 27, color: '#c7d3ea', lineHeight: 1.4, maxWidth: 620 }}>
              Wir finden die Firmen, die zu deinem Profil passen, und schicken dir neue Stellen per Mail.
            </div>
          </div>
        </div>

        {/* Handy mit Posteingang, wie im Hero */}
        <div
          style={{
            position: 'absolute',
            right: 90,
            top: 46,
            width: 300,
            height: 600,
            display: 'flex',
            flexDirection: 'column',
            borderRadius: 46,
            border: '10px solid #05080f',
            background: '#f6f7f9',
            color: '#0b0c0e',
            boxShadow: '0 40px 90px -20px rgba(0,0,0,0.7)',
            overflow: 'hidden',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 24px 0', fontSize: 11, fontWeight: 700 }}>
            <span>18:00</span>
            <div style={{ width: 96, height: 24, borderRadius: 99, background: '#0b0c0e' }} />
            <div style={{ display: 'flex', gap: 4 }}>
              <div style={{ width: 12, height: 8, borderRadius: 2, background: '#0b0c0e' }} />
              <div style={{ width: 20, height: 10, borderRadius: 3, border: '1.5px solid #0b0c0e' }} />
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', padding: '20px 12px 0' }}>
            <div style={{ fontSize: 20, fontWeight: 700, padding: '0 4px' }}>Posteingang</div>
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: 12, borderRadius: 16, background: '#ffffff', padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ fontWeight: 700 }}>Stellen-Scan</span>
                <span style={{ color: '#5b6370' }}>18:00</span>
              </div>
              <div style={{ marginTop: 4, fontSize: 14, fontWeight: 700 }}>4 neue Stellen für dich</div>
              <div style={{ fontSize: 12, color: '#5b6370' }}>Aus 214 geprüften Karriereseiten</div>
            </div>
            {jobs.map((job) => (
              <div key={job.title} style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 8, borderRadius: 16, background: '#ffffff', padding: 11, boxShadow: '0 8px 20px -12px rgba(31,58,104,0.35)' }}>
                <div style={{ display: 'flex', width: 34, height: 34 }}>
                  <Logo job={job} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', width: 150 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{job.title}</span>
                  <span style={{ fontSize: 12, color: '#5b6370', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{`${job.company} · ${job.place}`}</span>
                </div>
                <div style={{ display: 'flex', borderRadius: 99, background: '#ffd84d', padding: '2px 7px', fontSize: 10, fontWeight: 700, color: '#3d2f00' }}>Neu</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: fonts.length ? fonts : undefined },
  );
}
