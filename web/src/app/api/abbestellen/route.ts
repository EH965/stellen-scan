import { NextResponse, type NextRequest } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Mails ab- oder wieder anbestellen, ohne Anmeldung, über das Kennwort aus dem Link in der Mail.
 * - Ein-Klick aus dem Postfach (Kopfzeile List-Unsubscribe-Post, RFC 8058): Antwort 200 ohne Weiterleitung.
 * - Formular der Seite /abbestellen: danach zurück auf die Seite (on=1 schaltet die Mails wieder ein).
 * Nur POST: Link-Prüfer in Mail-Programmen rufen Links per GET ab und dürfen dabei nichts abbestellen.
 */
export async function POST(request: NextRequest) {
  const t = request.nextUrl.searchParams.get('t') ?? '';
  const on = request.nextUrl.searchParams.get('on') === '1';
  const fromPage = request.nextUrl.searchParams.get('seite') === '1';
  if (!UUID.test(t)) return new NextResponse('Ungültiger Link', { status: 400 });

  const { data, error } = await createServiceClient()
    .from('search_profiles')
    .update({ mail_off: !on })
    .eq('unsubscribe_token', t)
    .select('user_id');
  if (error) {
    console.error('Abbestellen fehlgeschlagen', error.code);
    return new NextResponse('Fehler', { status: 500 });
  }
  if (!fromPage) return new NextResponse(data?.length ? 'Abbestellt' : 'Unbekannt', { status: data?.length ? 200 : 404 });
  const url = new URL('/abbestellen', request.nextUrl.origin);
  url.searchParams.set('t', t);
  url.searchParams.set('ok', on ? 'an' : 'aus');
  return NextResponse.redirect(url, 303);
}
