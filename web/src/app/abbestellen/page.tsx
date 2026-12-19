import type { Metadata } from 'next';
import Link from 'next/link';
import { createServiceClient } from '@/lib/supabase/service';

export const metadata: Metadata = { title: 'Mails abbestellen', robots: { index: false } };
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ziel des Links "Mails abbestellen" in jeder Mail. Abbestellt wird erst mit dem Knopf (POST), nicht beim Öffnen. */
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ t?: string; ok?: string }> }) {
  const { t = '', ok } = await searchParams;
  const { data } = UUID.test(t)
    ? await createServiceClient().from('search_profiles').select('mail_off').eq('unsubscribe_token', t).maybeSingle<{ mail_off: boolean }>()
    : { data: null };

  let title: string, text: string, button: { label: string; on: boolean } | null;
  if (!data) {
    title = 'Dieser Link funktioniert nicht';
    text = 'Vielleicht ist das Konto schon gelöscht. Wenn du angemeldet bist, kannst du die Mails unter Abo & Zahlung abbestellen.';
    button = null;
  } else if (data.mail_off) {
    title = ok === 'aus' ? 'Erledigt, du bekommst keine Mails mehr' : 'Die Mails sind abbestellt';
    text = 'Dein Konto und deine gefundenen Stellen bleiben erhalten. Ohne Abo suchen wir für dich nicht mehr weiter. Du kannst die Mails jederzeit wieder einschalten.';
    button = { label: 'Mails wieder einschalten', on: true };
  } else {
    title = ok === 'an' ? 'Die Mails sind wieder eingeschaltet' : 'Mails von Stellen-Scan abbestellen?';
    text = ok === 'an'
      ? 'Wir schicken dir wieder neue, passende Stellen, sobald es welche gibt.'
      : 'Du bekommst dann keine Mails mit neuen Stellen mehr. Dein Konto und deine gefundenen Stellen bleiben erhalten.';
    button = ok === 'an' ? null : { label: 'Mails abbestellen', on: false };
  }

  return (
    <main className="section">
      <div className="container-page max-w-xl">
        <div className="card sm:p-8">
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="mt-3 text-ink-muted">{text}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {button && (
              <form action={`/api/abbestellen?t=${encodeURIComponent(t)}&seite=1${button.on ? '&on=1' : ''}`} method="post">
                <button type="submit" className={`btn btn-md ${button.on ? 'btn-secondary' : 'btn-primary'}`}>{button.label}</button>
              </form>
            )}
            <Link href="/" className="btn btn-md btn-secondary">Zur Startseite</Link>
          </div>
        </div>
      </div>
    </main>
  );
}
