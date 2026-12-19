import { NextRequest, NextResponse } from 'next/server';
import { entitled, planNames } from '@/lib/bewerben/config';
import { errorResponse, guard } from '@/lib/bewerben/http';
import { UserError } from '@/lib/bewerben/jobs';
import { confirmTemplate, removeTemplate, uploadTemplate } from '@/lib/bewerben/vorlage';

export const maxDuration = 60;

async function requireEntitled(service: Parameters<typeof entitled>[0], userId: string) {
  if (!(await entitled(service, userId))) throw new UserError(`Anschreiben mit KI sind in den Abos „${planNames()}“ enthalten.`, '/dashboard/abo', 403);
}

/** Vorlage hochladen und analysieren (multipart, Feld "file"). */
export async function POST(request: NextRequest) {
  const g = await guard();
  if (g instanceof NextResponse) return g;
  try {
    await requireEntitled(g.service, g.userId);
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return NextResponse.json({ error: 'Bitte wähle eine Datei aus.' }, { status: 400 });
    return NextResponse.json(await uploadTemplate(g.service, g.userId, file));
  } catch (e) {
    return errorResponse(e);
  }
}

/** Zuordnung bestätigen oder korrigieren: { roles: { [absatzId]: rolle } } */
export async function PUT(request: NextRequest) {
  const g = await guard();
  if (g instanceof NextResponse) return g;
  try {
    const body = (await request.json().catch(() => ({}))) as { roles?: Record<string, string> };
    return NextResponse.json(await confirmTemplate(g.service, g.userId, body.roles ?? {}));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE() {
  const g = await guard();
  if (g instanceof NextResponse) return g;
  try {
    await removeTemplate(g.service, g.userId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
