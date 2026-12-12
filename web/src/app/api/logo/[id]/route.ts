import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { fetchPublic } from '@/lib/safe-fetch';

/**
 * Firmenlogo über den eigenen Server laden, damit der Browser der Nutzer keine fremden Seiten abruft.
 * 1. das Logo, das der Scan auf der Webseite gefunden hat (keine SVG-Dateien)
 * 2. sonst das Favicon der Webseite über den Favicon-Dienst von Google (128 px)
 * 404, wenn beides fehlt; die Liste zeigt dann ein Gebäude-Symbol.
 */
async function loadImage(url: string) {
  // Manche Seiten betten ihr Logo direkt ein (data:image/png;base64,…): ohne Abruf auslesen, nur Rastergrafiken
  const inline = url.match(/^data:(image\/(?:png|jpeg|gif|webp|x-icon|vnd\.microsoft\.icon));base64,([A-Za-z0-9+/=]+)$/);
  if (inline) {
    const body = Buffer.from(inline[2], 'base64');
    if (body.byteLength > 300_000 || body.byteLength < 50) return null;
    return { body: new Uint8Array(body).buffer, type: inline[1] };
  }
  if (url.startsWith('data:')) return null;
  try {
    const { res } = await fetchPublic(url, { timeoutMs: 8_000, accept: 'image/*' });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !/^image\//.test(type) || /svg/.test(type)) return null;
    const body = await res.arrayBuffer();
    if (body.byteLength > 300_000 || body.byteLength < 50) return null;
    return { body, type };
  } catch {
    return null;
  }
}

function faviconUrl(website: string | null) {
  if (!website) return null;
  try {
    const host = new URL(website).hostname;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`;
  } catch {
    return null;
  }
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Öffentlich (auch für die Landingpages): Firmenlogos sind keine persönlichen Daten. Abgerufen werden nur die
  // gespeicherten Adressen der Firma, nie eine Adresse aus der Anfrage; das CDN hält die Bilder eine Woche vor.
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse(null, { status: 404 });
  const { data } = await createServiceClient().from('employers').select('logo_url, website').eq('id', id).maybeSingle();
  if (!data) return new NextResponse(null, { status: 404 });

  let image = data.logo_url ? await loadImage(data.logo_url) : null;
  const fallback = faviconUrl(data.website);
  if (!image && fallback) image = await loadImage(fallback);
  if (!image) return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400' } });

  return new NextResponse(image.body, {
    headers: { 'Content-Type': image.type, 'Cache-Control': 'public, max-age=604800, s-maxage=604800, immutable', 'X-Content-Type-Options': 'nosniff' },
  });
}
