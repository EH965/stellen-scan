import 'server-only';
/** Gemeinsame Bausteine der Routen unter /api/bewerben: Schalter, Anmeldung, Fehler als JSON. */
import { NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { enabledFor } from './config';
import { UserError } from './jobs';

export const notFound = () => NextResponse.json({ error: 'Nicht gefunden' }, { status: 404 });

/** Angemeldeter Nutzer mit freigeschalteter Funktion, sonst eine fertige Antwort (404 bei Schalter aus). */
export async function guard(): Promise<{ userId: string; service: ReturnType<typeof createServiceClient>; supabase: Awaited<ReturnType<typeof getUser>>['supabase'] } | NextResponse> {
  const { user, supabase } = await getUser();
  if (!user) return enabledFor('x') ? NextResponse.json({ error: 'Bitte melde dich an.' }, { status: 401 }) : notFound();
  if (!enabledFor(user.id)) return notFound();
  return { userId: user.id, service: createServiceClient(), supabase };
}

export function errorResponse(e: unknown) {
  if (e instanceof UserError) return NextResponse.json({ error: e.message, link: e.link }, { status: e.status });
  console.error('[bewerben] Fehler:', e instanceof Error ? e.message : 'unbekannt');
  return NextResponse.json({ error: 'Dabei ist etwas schiefgegangen. Bitte versuch es noch einmal.' }, { status: 500 });
}
