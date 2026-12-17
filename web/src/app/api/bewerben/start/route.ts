import { NextRequest, NextResponse } from 'next/server';
import { startApplication } from '@/lib/bewerben/jobs';
import { errorResponse, guard } from '@/lib/bewerben/http';

export const maxDuration = 60;

/** Anschreiben starten: { postingUrl } für eine Stelle aus der Liste oder { test: true } für das Test-Anschreiben. */
export async function POST(request: NextRequest) {
  const g = await guard();
  if (g instanceof NextResponse) return g;
  try {
    const body = (await request.json().catch(() => ({}))) as { postingUrl?: string; test?: boolean };
    const test = body.test === true;
    const url = String(body.postingUrl ?? '');
    if (!test && !url) return NextResponse.json({ error: 'Stelle fehlt.' }, { status: 400 });
    return NextResponse.json(await startApplication(g.service, g.userId, url, test));
  } catch (e) {
    return errorResponse(e);
  }
}
