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
    return NextResponse.json(await startApplication(g.service, g.userId, url, false));
  } catch (e) {
    return errorResponse(e);
  }
}
