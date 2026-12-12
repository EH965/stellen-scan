import 'server-only';
import { unstable_cache } from 'next/cache';
import { createServiceClient } from '@/lib/supabase/service';

/**
 * Landingpages „Berufsfeld + Stadt“ (z. B. /jobs/softwareentwicklung/muenchen) aus den eigenen Scan-Daten.
 *
 * Best Practice für automatisch erzeugte Seiten:
 * - Kandidaten = TOPICS × PLACES, veröffentlicht wird aber nur, was genug echte Daten hat (MIN_JOBS, MIN_EMPLOYERS).
 *   Alles darunter gibt 404 und steht nicht in der Sitemap, damit Google keine dünnen Seiten sieht.
 * - Aktualität: Übersicht und Seiten werden alle REVALIDATE Sekunden neu aus der Datenbank gebaut (ISR).
 *   Neue Städte erscheinen von selbst, sobald dort genug Stellen gescannt sind.
 * - Muster mit \b (Wortgrenze) gelten in JavaScript; für Postgres wird daraus \y.
 */

export const REVALIDATE = 21_600; // 6 Stunden
export const MIN_JOBS = 10;
export const MIN_EMPLOYERS = 5;
const RECENT_DAYS = 14;

export type Topic = { slug: string; name: string; pattern: string; intro: string; examples: string[] };
export type Place = { slug: string; name: string; lat: number; lon: number; radiusKm: number; aliases?: string[] };

export const TOPICS: Topic[] = [
  { slug: 'softwareentwicklung', name: 'Softwareentwicklung', pattern: '(software|developer|entwickler|devops|frontend|backend|full.?stack|programmier)', intro: 'Gesucht werden Entwickler für Web, Cloud, Embedded und Unternehmenssoftware, vom Berufseinstieg bis zur Teamleitung.', examples: ['Softwareentwickler', 'Full-Stack-Entwickler', 'DevOps Engineer', 'Embedded-Entwickler'] },
  { slug: 'data-ki', name: 'Data Science & KI', pattern: '(data scien|data engineer|data analyst|machine learning|\\bki\\b|\\bai\\b|artificial intelligence|künstliche intelligenz|analytics|\\bml\\b)', intro: 'Datenanalyse, Machine Learning und KI sind in Forschung, Industrie und Beratung gefragt.', examples: ['Data Scientist', 'Data Engineer', 'Machine Learning Engineer', 'Data Analyst'] },
  { slug: 'it-administration', name: 'IT-Administration & Support', pattern: '(it.?support|administrator|system.?admin|netzwerk|network|it.?security|cyber|cloud engineer|it.?infrastruktur|helpdesk|service desk|it.?systemelektron)', intro: 'Unternehmen suchen Fachleute, die Netzwerke, Server, Arbeitsplätze und IT-Sicherheit betreuen.', examples: ['Systemadministrator', 'IT-Support', 'Netzwerkadministrator', 'IT-Security Engineer'] },
  { slug: 'elektrotechnik', name: 'Elektrotechnik & Elektronik', pattern: '(elektro|electric|electronic|elektronik|hardware|schaltungs|leistungselektron)', intro: 'Von der Schaltungsentwicklung bis zur Elektroinstallation: Elektrotechnik ist in Industrie, Energie und Fahrzeugbau gefragt.', examples: ['Elektroingenieur', 'Hardwareentwickler', 'Elektroniker', 'Elektrotechniker'] },
  { slug: 'maschinenbau', name: 'Maschinenbau & Konstruktion', pattern: '(konstrukt|maschinenbau|mechanical|\\bcad\\b|design engineer|mechanik)', intro: 'Konstrukteure und Ingenieure entwickeln Maschinen, Anlagen und Fahrzeuge, oft mit CAD und Simulation.', examples: ['Konstrukteur', 'Maschinenbauingenieur', 'Mechanical Engineer', 'Entwicklungsingenieur'] },
  { slug: 'produktion-technik', name: 'Produktion & Technik', pattern: '(produktion|fertigung|montage|production|manufactur|mechatronik|instandhalt|maintenance|servicetechnik|techniker|inbetriebnahme)', intro: 'In Produktion, Montage und Instandhaltung werden Facharbeiter, Techniker und Meister gesucht.', examples: ['Mechatroniker', 'Servicetechniker', 'Produktionsmitarbeiter', 'Instandhalter'] },
  { slug: 'qualitaetsmanagement', name: 'Qualitätsmanagement', pattern: '(qualität|quality|\\bqm\\b|\\bqs\\b|test engineer|validation|validierung|prüfingenieur)', intro: 'Qualitätsmanager und Prüfingenieure sichern Produkte und Prozesse in Industrie, Medizintechnik und Software.', examples: ['Qualitätsmanager', 'Quality Engineer', 'Test Engineer', 'Validierungsingenieur'] },
  { slug: 'projektmanagement', name: 'Projektmanagement', pattern: '(projektmanag|project manag|projektleit|program manag|product owner|scrum|produktmanag|product manag)', intro: 'Projekt- und Produktmanager koordinieren Teams, Budgets und Termine, oft mit agilen Methoden.', examples: ['Projektmanager', 'Projektleiter', 'Product Owner', 'Produktmanager'] },
  { slug: 'vertrieb', name: 'Vertrieb & Kundenbetreuung', pattern: '(vertrieb|sales|account manager|key account|kundenbetreu|kundenservice|customer success|außendienst|innendienst|business development)', intro: 'Im Vertrieb zählen Beratung und Kundenkontakt, vom Innendienst bis zum Key Account Management.', examples: ['Key Account Manager', 'Vertrieb Innendienst', 'Außendienst', 'Customer Success Manager'] },
  { slug: 'marketing', name: 'Marketing & Kommunikation', pattern: '(marketing|social media|content|kommunikation|communications|\\bpr\\b|brand|seo)', intro: 'Marketing und Kommunikation verbinden Kreativität mit Zahlen, vom Content bis zur Kampagne.', examples: ['Marketing Manager', 'Content Manager', 'Social Media Manager', 'PR-Referent'] },
  { slug: 'finanzen-controlling', name: 'Finanzen & Controlling', pattern: '(controlling|controller|buchhalt|accounting|accountant|finanz|finance|steuer|\\btax\\b|treasury|lohn|payroll)', intro: 'Controller, Buchhalter und Finanzexperten werden in fast jeder Branche gebraucht.', examples: ['Controller', 'Buchhalter', 'Financial Analyst', 'Steuerfachangestellte'] },
  { slug: 'personal-hr', name: 'Personal & HR', pattern: '(personal|\\bhr\\b|human resources|recruit|talent acquisition|people partner|people manag)', intro: 'Personaler kümmern sich um Recruiting, Entwicklung und Verwaltung der Mitarbeitenden.', examples: ['HR Business Partner', 'Recruiter', 'Personalreferent', 'Talent Acquisition'] },
  { slug: 'einkauf-logistik', name: 'Einkauf & Logistik', pattern: '(einkauf|procurement|purchas|logistik|logistics|supply chain|lager|warehouse|disponent|materialwirtschaft)', intro: 'Einkauf und Logistik sorgen dafür, dass Material, Waren und Teile rechtzeitig da sind.', examples: ['Einkäufer', 'Supply Chain Manager', 'Logistiker', 'Disponent'] },
  { slug: 'buero-verwaltung', name: 'Büro & Verwaltung', pattern: '(assistenz|assistant|sachbearbeit|office|verwaltung|empfang|kaufmännisch|administration)', intro: 'Kaufmännische Fachkräfte und Assistenzen halten Abläufe in Unternehmen am Laufen.', examples: ['Office Manager', 'Sachbearbeiter', 'Assistenz der Geschäftsführung', 'Kaufmännischer Mitarbeiter'] },
  { slug: 'beratung', name: 'Beratung & Consulting', pattern: '(berater|consultant|consulting)', intro: 'Beratungen suchen Consultants für Strategie, IT, Finanzen und Technik.', examples: ['Consultant', 'IT-Berater', 'Unternehmensberater', 'SAP Berater'] },
  { slug: 'werkstudent-praktikum', name: 'Werkstudent & Praktikum', pattern: '(werkstudent|working student|praktik|praktikum|\\bintern\\b|internship|abschlussarbeit|masterarbeit|bachelorarbeit|thesis)', intro: 'Werkstudentenjobs, Praktika und Abschlussarbeiten sind der beste Weg in ein Unternehmen.', examples: ['Werkstudent', 'Praktikum', 'Masterarbeit', 'Internship'] },
  { slug: 'ausbildung', name: 'Ausbildung & duales Studium', pattern: '(ausbildung|auszubildende|azubi|duales studium|dualer student|apprentice)', intro: 'Ausbildungsplätze und duale Studiengänge bei Arbeitgebern in der Region.', examples: ['Ausbildung', 'Duales Studium', 'Azubi', 'Ausbildung Mechatroniker'] },
];

// Großstädte, je Ballungsraum eine; Umkreis so, dass sich Nachbarstädte kaum überschneiden
export const PLACES: Place[] = [
  { slug: 'muenchen', name: 'München', lat: 48.137, lon: 11.575, radiusKm: 30, aliases: ['munich', 'muenchen'] },
  { slug: 'berlin', name: 'Berlin', lat: 52.52, lon: 13.405, radiusKm: 30 },
  { slug: 'hamburg', name: 'Hamburg', lat: 53.551, lon: 9.994, radiusKm: 30 },
  { slug: 'koeln', name: 'Köln', lat: 50.938, lon: 6.96, radiusKm: 20, aliases: ['cologne', 'koeln'] },
  { slug: 'frankfurt', name: 'Frankfurt am Main', lat: 50.11, lon: 8.682, radiusKm: 25, aliases: ['frankfurt'] },
  { slug: 'stuttgart', name: 'Stuttgart', lat: 48.776, lon: 9.183, radiusKm: 25 },
  { slug: 'duesseldorf', name: 'Düsseldorf', lat: 51.227, lon: 6.773, radiusKm: 20, aliases: ['dusseldorf', 'duesseldorf'] },
  { slug: 'leipzig', name: 'Leipzig', lat: 51.34, lon: 12.375, radiusKm: 25 },
  { slug: 'dortmund', name: 'Dortmund', lat: 51.514, lon: 7.468, radiusKm: 15 },
  { slug: 'essen', name: 'Essen', lat: 51.456, lon: 7.012, radiusKm: 15 },
  { slug: 'bremen', name: 'Bremen', lat: 53.079, lon: 8.802, radiusKm: 25 },
  { slug: 'dresden', name: 'Dresden', lat: 51.05, lon: 13.738, radiusKm: 25 },
  { slug: 'hannover', name: 'Hannover', lat: 52.375, lon: 9.732, radiusKm: 25, aliases: ['hanover'] },
  { slug: 'nuernberg', name: 'Nürnberg', lat: 49.452, lon: 11.077, radiusKm: 25, aliases: ['nuremberg', 'nuernberg'] },
  { slug: 'bielefeld', name: 'Bielefeld', lat: 52.021, lon: 8.532, radiusKm: 20 },
  { slug: 'bonn', name: 'Bonn', lat: 50.737, lon: 7.098, radiusKm: 12 },
  { slug: 'muenster', name: 'Münster', lat: 51.961, lon: 7.626, radiusKm: 20, aliases: ['muenster'] },
  { slug: 'karlsruhe', name: 'Karlsruhe', lat: 49.007, lon: 8.404, radiusKm: 20 },
  { slug: 'mannheim', name: 'Mannheim', lat: 49.487, lon: 8.466, radiusKm: 20 },
  { slug: 'augsburg', name: 'Augsburg', lat: 48.371, lon: 10.898, radiusKm: 25 },
  { slug: 'mainz', name: 'Mainz', lat: 49.993, lon: 8.247, radiusKm: 15 },
  { slug: 'aachen', name: 'Aachen', lat: 50.776, lon: 6.084, radiusKm: 20 },
  { slug: 'kiel', name: 'Kiel', lat: 54.323, lon: 10.123, radiusKm: 20 },
  { slug: 'freiburg', name: 'Freiburg im Breisgau', lat: 47.999, lon: 7.842, radiusKm: 20, aliases: ['freiburg'] },
  { slug: 'ingolstadt', name: 'Ingolstadt', lat: 48.766, lon: 11.426, radiusKm: 20 },
  { slug: 'regensburg', name: 'Regensburg', lat: 49.013, lon: 12.102, radiusKm: 20 },
  { slug: 'wuerzburg', name: 'Würzburg', lat: 49.792, lon: 9.953, radiusKm: 20, aliases: ['wuerzburg'] },
  { slug: 'ulm', name: 'Ulm', lat: 48.401, lon: 9.988, radiusKm: 20 },
  { slug: 'rostock', name: 'Rostock', lat: 54.092, lon: 12.099, radiusKm: 20 },
  { slug: 'erfurt', name: 'Erfurt', lat: 50.978, lon: 11.029, radiusKm: 20 },
  { slug: 'magdeburg', name: 'Magdeburg', lat: 52.131, lon: 11.64, radiusKm: 20 },
  { slug: 'kassel', name: 'Kassel', lat: 51.312, lon: 9.479, radiusKm: 20 },
  { slug: 'braunschweig', name: 'Braunschweig', lat: 52.269, lon: 10.521, radiusKm: 15 },
  { slug: 'wolfsburg', name: 'Wolfsburg', lat: 52.423, lon: 10.787, radiusKm: 12 },
  { slug: 'saarbruecken', name: 'Saarbrücken', lat: 49.24, lon: 6.997, radiusKm: 20, aliases: ['saarbruecken'] },
  { slug: 'osnabrueck', name: 'Osnabrück', lat: 52.28, lon: 8.047, radiusKm: 20, aliases: ['osnabrueck'] },
  { slug: 'oldenburg', name: 'Oldenburg', lat: 53.143, lon: 8.214, radiusKm: 20 },
  { slug: 'luebeck', name: 'Lübeck', lat: 53.866, lon: 10.687, radiusKm: 20, aliases: ['luebeck'] },
  { slug: 'chemnitz', name: 'Chemnitz', lat: 50.828, lon: 12.921, radiusKm: 20 },
  { slug: 'heilbronn', name: 'Heilbronn', lat: 49.142, lon: 9.219, radiusKm: 20 },
  { slug: 'paderborn', name: 'Paderborn', lat: 51.718, lon: 8.757, radiusKm: 20 },
  { slug: 'goettingen', name: 'Göttingen', lat: 51.541, lon: 9.916, radiusKm: 20, aliases: ['goettingen'] },
  { slug: 'koblenz', name: 'Koblenz', lat: 50.356, lon: 7.594, radiusKm: 20 },
  { slug: 'trier', name: 'Trier', lat: 49.75, lon: 6.637, radiusKm: 20 },
  { slug: 'jena', name: 'Jena', lat: 50.927, lon: 11.589, radiusKm: 15 },
  { slug: 'bamberg', name: 'Bamberg', lat: 49.892, lon: 10.887, radiusKm: 20 },
  { slug: 'rosenheim', name: 'Rosenheim', lat: 47.857, lon: 12.118, radiusKm: 20 },
  { slug: 'landshut', name: 'Landshut', lat: 48.537, lon: 12.152, radiusKm: 20 },
  { slug: 'passau', name: 'Passau', lat: 48.574, lon: 13.431, radiusKm: 20 },
  { slug: 'konstanz', name: 'Konstanz', lat: 47.66, lon: 9.175, radiusKm: 20 },
];

export const topicFor = (slug: string) => TOPICS.find((t) => t.slug === slug);
export const placeFor = (slug: string) => PLACES.find((p) => p.slug === slug);
const jsRegex = (t: Topic) => new RegExp(t.pattern, 'i');
const pgRegex = (t: Topic) => t.pattern.replace(/\\b/g, '\\y');

function km(aLat: number, aLon: number, bLat: number, bLon: number) {
  const r = Math.PI / 180;
  const x = Math.sin(aLat * r) * Math.sin(bLat * r) + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.cos((bLon - aLon) * r);
  return 6371 * Math.acos(Math.min(1, x));
}

type Employer = { id: string; name: string; city: string | null; lat: number | null; lon: number | null; careers_url: string | null; logo_url: string | null; website: string | null };
type Posting = { url: string; link_url: string | null; title: string; location: string | null; first_seen: string; lat: number | null; lon: number | null; employer_id: string };

/** PostgREST liefert höchstens 1000 Zeilen je Abfrage: seitenweise holen. */
async function fetchAll<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

const since = () => new Date(Date.now() - RECENT_DAYS * 86_400_000).toISOString();

/** Firmen im Umkreis und die Ortsnamen, die als „hier“ zählen (Stadt, Aliase, Orte dieser Firmen). */
function localContext(place: Place, employers: Employer[]) {
  const near = new Map(employers.filter((e) => e.lat != null && e.lon != null && km(place.lat, place.lon, e.lat, e.lon) <= place.radiusKm).map((e) => [e.id, e]));
  const names = new Set([place.name.toLowerCase(), ...(place.aliases ?? []), ...[...near.values()].map((e) => e.city?.toLowerCase()).filter((c): c is string => Boolean(c))]);
  // Die Stelle selbst muss hier liegen: Firmen aus der Stadt schreiben auch Stellen in anderen Städten oder Ländern aus.
  // Ohne Ort zählt sie nicht, lieber weniger Stellen, die stimmen.
  const isLocal = (p: Pick<Posting, 'lat' | 'lon' | 'location'>) => {
    if (p.lat != null && p.lon != null) return km(place.lat, place.lon, p.lat, p.lon) <= place.radiusKm;
    const loc = p.location?.toLowerCase();
    return Boolean(loc) && [...names].some((n) => loc!.includes(n));
  };
  return { near, isLocal };
}

export type IndexEntry = { topic: string; place: string; jobs: number; employers: number };

/** Welche Seiten genug Daten haben. Einmal je REVALIDATE gerechnet und zwischengespeichert (klein: nur Zahlen). */
export const landingIndex = unstable_cache(
  async (): Promise<{ entries: IndexEntry[]; updatedAt: string }> => {
    const db = createServiceClient();
    const [employers, postings] = await Promise.all([
      fetchAll<Employer>((a, b) => db.from('employers').select('id, name, city, lat, lon, careers_url, logo_url, website').not('lat', 'is', null).order('id').range(a, b)),
      fetchAll<Posting>((a, b) =>
        db.from('postings').select('url, link_url, title, location, first_seen, lat, lon, employer_id').gte('last_seen', since()).not('employer_id', 'is', null).order('url').range(a, b),
      ),
    ]);
    const entries: IndexEntry[] = [];
    for (const place of PLACES) {
      const { near, isLocal } = localContext(place, employers);
      if (near.size < MIN_EMPLOYERS) continue;
      const local = postings.filter((p) => near.has(p.employer_id) && isLocal(p));
      for (const topic of TOPICS) {
        const re = jsRegex(topic);
        // Wie auf der Seite: gleicher Titel bei derselben Firma zählt einmal
        const hits = new Set(local.filter((p) => re.test(p.title)).map((p) => `${p.employer_id}|${p.title.toLowerCase().trim()}`));
        const emp = new Set([...hits].map((k) => k.split('|')[0])).size;
        if (hits.size >= MIN_JOBS && emp >= MIN_EMPLOYERS) entries.push({ topic: topic.slug, place: place.slug, jobs: hits.size, employers: emp });
      }
    }
    return { entries, updatedAt: new Date().toISOString() };
  },
  ['landing-index-v1'],
  { revalidate: REVALIDATE, tags: ['landing'] },
);

/** Alle veröffentlichten Seiten; bei einem Datenbankfehler leer statt Absturz (z. B. beim Build). */
export async function publishedPages() {
  try {
    return await landingIndex();
  } catch (err) {
    console.error('Landingpage-Übersicht fehlgeschlagen', err);
    return { entries: [] as IndexEntry[], updatedAt: new Date().toISOString() };
  }
}

export type LandingJob = { url: string; title: string; company: string; location: string | null; firstSeen: string };
export type LandingEmployer = { id: string; name: string; city: string | null; careersUrl: string | null; hasLogo: boolean; jobs: number };
export type LandingData = {
  jobs: LandingJob[];
  employers: LandingEmployer[];
  towns: { name: string; jobs: number }[];
  jobCount: number;
  employerCount: number;
  updatedAt: string;
};

/** Daten einer Seite: alle aktuellen Stellen des Berufsfelds im Umkreis, neueste zuerst. */
export async function landingData(topic: Topic, place: Place): Promise<LandingData> {
  const db = createServiceClient();
  // Grob vorfiltern (Rechteck um den Ort), genau rechnen wir danach
  const dLat = place.radiusKm / 111;
  const dLon = place.radiusKm / (111 * Math.cos((place.lat * Math.PI) / 180));
  const employers = await fetchAll<Employer>((a, b) =>
    db
      .from('employers')
      .select('id, name, city, lat, lon, careers_url, logo_url, website')
      .gte('lat', place.lat - dLat)
      .lte('lat', place.lat + dLat)
      .gte('lon', place.lon - dLon)
      .lte('lon', place.lon + dLon)
      .order('id')
      .range(a, b),
  );
  const { near, isLocal } = localContext(place, employers);
  const ids = [...near.keys()];
  const postings: Posting[] = [];
  // In Blöcken, damit die Adresse der Abfrage nicht zu lang wird
  for (let i = 0; i < ids.length; i += 150) {
    const chunk = ids.slice(i, i + 150);
    postings.push(
      ...(await fetchAll<Posting>((a, b) =>
        db
          .from('postings')
          .select('url, link_url, title, location, first_seen, lat, lon, employer_id')
          .in('employer_id', chunk)
          .gte('last_seen', since())
          .filter('title', 'imatch', pgRegex(topic))
          .order('url')
          .range(a, b),
      )),
    );
  }
  postings.sort((a, b) => b.first_seen.localeCompare(a.first_seen));

  const seen = new Set<string>();
  const jobs: LandingJob[] = [];
  const byEmployer = new Map<string, LandingEmployer>();
  const towns = new Map<string, number>();
  for (const p of postings) {
    const e = near.get(p.employer_id);
    if (!e || !isLocal(p)) continue;
    const key = `${e.id}|${p.title.toLowerCase().trim()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    jobs.push({ url: p.link_url || p.url, title: p.title, company: e.name, location: p.location, firstSeen: p.first_seen });
    const entry = byEmployer.get(e.id) ?? { id: e.id, name: e.name, city: e.city, careersUrl: e.careers_url, hasLogo: Boolean(e.logo_url || e.website), jobs: 0 };
    entry.jobs += 1;
    byEmployer.set(e.id, entry);
    if (e.city) towns.set(e.city, (towns.get(e.city) ?? 0) + 1);
  }
  return {
    jobs,
    employers: [...byEmployer.values()].sort((a, b) => b.jobs - a.jobs || a.name.localeCompare(b.name, 'de')),
    towns: [...towns.entries()].map(([name, n]) => ({ name, jobs: n })).sort((a, b) => b.jobs - a.jobs),
    jobCount: jobs.length,
    employerCount: byEmployer.size,
    updatedAt: new Date().toISOString(),
  };
}
