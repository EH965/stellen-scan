import { NextRequest, NextResponse } from 'next/server';
import { advance, type Input } from '@/lib/bewerben/jobs';
import { errorResponse, guard } from '@/lib/bewerben/http';

export const maxDuration = 60;

/** Nächsten Teilschritt ausführen; optional mit Eingabe des Nutzers (Beschreibung oder Firmendaten). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard();
  if (g instanceof NextResponse) return g;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: 'Nicht gefunden' }, { status: 404 });
  try {
    const body = (await request.json().catch(() => ({}))) as { input?: Input };
    return NextResponse.json(await advance(g.service, g.userId, id, body.input));
  } catch (e) {
    return errorResponse(e);
  }
}
