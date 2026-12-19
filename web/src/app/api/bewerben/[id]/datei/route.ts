import { NextRequest, NextResponse } from 'next/server';
import { fileFor, getApplication } from '@/lib/bewerben/jobs';
import { guard, notFound } from '@/lib/bewerben/http';
import { asciiName } from '@/lib/bewerben/letter';

const TYPES = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
} as const;

/** Word oder PDF herunterladen (?format=docx|pdf); ?ansehen=1 zeigt das PDF im Browser (Vorschau). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard();
  if (g instanceof NextResponse) return g;
  const { id } = await params;
  const format = request.nextUrl.searchParams.get('format') === 'docx' ? 'docx' : 'pdf';
  if (!/^[0-9a-f-]{36}$/.test(id)) return notFound();
  const row = await getApplication(g.service, g.userId, id);
  if (!row || row.status !== 'done') return notFound();
  const file = await fileFor(g.service, row, format);
  if (!file) return notFound();
  const inline = format === 'pdf' && request.nextUrl.searchParams.get('ansehen') === '1';
  return new NextResponse(file.bytes as BodyInit, {
    headers: {
      'Content-Type': TYPES[format],
      // Name mit Umlauten und Leerzeichen (filename*), dazu eine ASCII-Fassung für ältere Programme
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${asciiName(file.name)}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
