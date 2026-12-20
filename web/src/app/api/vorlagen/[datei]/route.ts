import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { VORLAGEN, isSubscriber } from '@/lib/vorlagen';

/** Download einer Word-Vorlage, nur für Abonnenten. Nur Dateien aus der festen Liste (kein freier Pfad). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ datei: string }> }) {
  const { datei } = await params;
  const v = VORLAGEN.find((x) => x.file === datei);
  if (!v) return NextResponse.json({ error: 'Vorlage nicht gefunden.' }, { status: 404 });
  const { user } = await getUser();
  if (!user) return NextResponse.json({ error: 'Bitte melde dich an.' }, { status: 401 });
  if (!(await isSubscriber(createServiceClient(), user.id))) {
    return NextResponse.json({ error: 'Die Vorlagen sind in jedem Abo enthalten.' }, { status: 403 });
  }
  const data = await readFile(path.join(process.cwd(), 'vorlagen', v.file));
  return new NextResponse(new Uint8Array(data), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': `attachment; filename="${v.file}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
