import { NextRequest, NextResponse } from 'next/server';
import { startApplication } from '@/lib/bewerben/jobs';
import { errorResponse, guard } from '@/lib/bewerben/http';

export const maxDuration = 60;

/** Anschreiben starten: { postingUrl } für eine Stelle aus der Liste. (Test-Anschreiben gibt es nicht mehr.) */
export async function POST(request: NextRequest) {
  const g = await guard();
  if (g instanceof NextResponse) return g;
  try {
    const body = (await request.json().catch(() => ({}))) as { postingUrl?: string };
    const url = String(body.postingUrl ?? '');
    if (!url) return NextResponse.json({ error: 'Stelle fehlt.' }, { status: 400 });
    // Vor dem Service-Client die Sichtbarkeit unter den RLS-Regeln des Nutzers prüfen.
    const { data: hit, error } = await g.supabase.from('user_postings').select('posting_url').eq('user_id', g.userId).eq('posting_url', url).maybeSingle();
    if (error) return NextResponse.json({ error: 'Die Stelle konnte nicht geprüft werden.' }, { status: 500 });
    if (!hit) return NextResponse.json({ error: 'Diese Stelle ist nicht in deiner freigegebenen Liste.' }, { status: 404 });
    return NextResponse.json(await startApplication(g.service, g.userId, url, false));
  } catch (e) {
    return errorResponse(e);
  }
}
