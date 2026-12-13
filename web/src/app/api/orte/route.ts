import { NextRequest, NextResponse } from 'next/server';
import { getUser } from '@/lib/supabase/server';
import { searchPlaces } from '@/lib/places';

/** Ortsvorschläge für das Suchprofil. Nur für angemeldete Nutzer, damit niemand den Dienst über uns abfragt. */
export async function GET(req: NextRequest) {
  const { user } = await getUser();
  // lokal ohne Anmeldung, damit die Vorschau (/vorschau/onboarding) die Liste zeigt
  if (!user && process.env.NODE_ENV !== 'development') return NextResponse.json({ places: [] }, { status: 401 });
  const places = await searchPlaces(req.nextUrl.searchParams.get('q') ?? '');
  return NextResponse.json({ places: places ?? [], offline: places === null });
}
