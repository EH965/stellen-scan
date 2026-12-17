import { NextResponse } from 'next/server';
import { getApplication, view } from '@/lib/bewerben/jobs';
import { guard, notFound } from '@/lib/bewerben/http';

/** Stand eines Anschreibens (für erneutes Öffnen). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard();
  if (g instanceof NextResponse) return g;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return notFound();
  const row = await getApplication(g.service, g.userId, id);
  return row ? NextResponse.json(view(row)) : notFound();
}
