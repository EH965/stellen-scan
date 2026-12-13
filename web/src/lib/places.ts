/**
 * Orte in Deutschland für die Ortsauswahl im Suchprofil, über Photon (komoot, OpenStreetMap-Daten, frei nutzbar).
 * Der Abruf läuft über unseren Server: der Browser der Nutzer fragt keinen fremden Dienst an.
 */
export type Place = { label: string; value: string; lat: number; lon: number };

const PHOTON = 'https://photon.komoot.io/api/';
const GERMANY_BBOX = '5.8,47.2,15.1,55.1';

type Feature = {
  geometry: { coordinates: [number, number] };
  properties: {
    type?: string; osm_key?: string; osm_value?: string; countrycode?: string; name?: string; postcode?: string;
    city?: string; county?: string; state?: string;
  };
};

/** Bis zu 6 Orte in Deutschland zur Eingabe ("Münch" → München, Bayern; "80331" → 80331 München).
 *  null, wenn der Dienst nicht erreichbar ist (dann gilt die Eingabe ohne Prüfung). */
export async function searchPlaces(input: string): Promise<Place[] | null> {
  const q = input.trim().slice(0, 80);
  if (q.length < 2) return [];
  const plz = /^\d{4,5}$/.test(q);
  const params = new URLSearchParams({ q, lang: 'de', limit: plz ? '10' : '12', bbox: GERMANY_BBOX });
  if (!plz) ['city', 'district'].forEach((l) => params.append('layer', l));
  let features: Feature[];
  try {
    const res = await fetch(`${PHOTON}?${params}`, {
      headers: { 'User-Agent': 'stellen-scan.de Ortsauswahl' },
      signal: AbortSignal.timeout(5_000),
      next: { revalidate: 86_400 },
    });
    if (!res.ok) return null;
    features = ((await res.json()) as { features?: Feature[] }).features ?? [];
  } catch {
    return null;
  }

  // Städte vor Dörfern gleichen Namens: "Halle" → zuerst Halle (Saale)
  const rank = (f: Feature) => ({ city: 0, town: 1 } as Record<string, number>)[f.properties.osm_value ?? ''] ?? 2;
  if (!plz) features = [...features].sort((a, b) => rank(a) - rank(b));

  const out: Place[] = [];
  const seen = new Set<string>();
  for (const f of features) {
    const p = f.properties;
    if (p.countrycode !== 'DE' || !p.name) continue;
    const [lon, lat] = f.geometry.coordinates;
    let place: Place;
    if (plz) {
      // Postleitzahl-Gebiete heißen wie ihre Nummer ("80331", Stadt in city), andere Treffer tragen sie in postcode
      const code = /^\d{5}$/.test(p.name) ? p.name : p.postcode;
      const town = /^\d+$/.test(p.name) ? p.city : p.city ?? p.name;
      if (!code?.startsWith(q) || !town) continue;
      place = { label: `${code} ${town}`, value: `${code} ${town}`, lat, lon };
    } else {
      // Stadtteile mit ihrer Stadt ("Garbsen-Mitte, Garbsen"), sonst Landkreis und Land zur Unterscheidung
      const name = p.type === 'district' && p.city && p.city !== p.name ? `${p.name}, ${p.city}` : p.name;
      const area = [p.county, p.state].filter((x) => x && x !== p.name).join(', ');
      place = { label: area ? `${name}, ${area}` : name, value: name, lat, lon };
    }
    if (seen.has(place.label)) continue;
    seen.add(place.label);
    out.push(place);
    if (out.length === 6) break;
  }
  return out;
}
