import type { Frequency } from './plans';

/** Wie viel Berufserfahrung die Stellen verlangen dürfen (Mehrfachauswahl). */
export type ExperienceLevel = '0-3' | '3-5' | '5-10' | '10+';

export const EXPERIENCE_OPTIONS: { value: ExperienceLevel; label: string }[] = [
  { value: '0-3', label: '0 bis 3 Jahre' },
  { value: '3-5', label: '3 bis 5 Jahre' },
  { value: '5-10', label: '5 bis 10 Jahre' },
  { value: '10+', label: 'Mehr als 10 Jahre' },
];

/** Stellen für Studierende und den Einstieg: je eine eigene Auswahl neben den Jahren. */
export type EntryKind = 'werkstudent' | 'praktikum' | 'abschlussarbeit' | 'trainee';

export const ENTRY_OPTIONS: { value: EntryKind; label: string }[] = [
  { value: 'werkstudent', label: 'Werkstudent' },
  { value: 'praktikum', label: 'Praktikum' },
  { value: 'abschlussarbeit', label: 'Abschlussarbeit' },
  { value: 'trainee', label: 'Trainee' },
];


/** Branchen zur Auswahl, für alle Berufsfelder. Eigene Einträge sind zusätzlich möglich. */
export const INDUSTRIES = [
  'Automobil & Zulieferer',
  'Luft- und Raumfahrt',
  'Verteidigung & Sicherheit',
  'Maschinen- und Anlagenbau',
  'Robotik & Automatisierung',
  'Elektrotechnik & Elektronik',
  'Energie & Umwelt',
  'Bahn & Verkehr',
  'Bau & Architektur',
  'Ingenieur- und Planungsbüros',
  'Chemie & Materialien',
  'Medizintechnik',
  'Pharma & Biotech',
  'Medizin, Gesundheit & Pflege',
  'Sport, Fitness & Sportwissenschaft',
  'IT & Software',
  'Telekommunikation',
  'Internet & E-Commerce',
  'Banken & Finanzen',
  'Versicherungen',
  'Unternehmensberatung',
  'Wirtschaftsprüfung, Recht & Steuern',
  'Handel & Konsumgüter',
  'Lebensmittel & Getränke',
  'Logistik & Transport',
  'Medien, Verlage & Werbung',
  'Kultur, Kunst & Archive',
  'Bildung',
  'Forschung & Hochschulen',
  'Öffentlicher Dienst & Verwaltung',
  'Soziales & Non-Profit',
  'Tourismus & Gastgewerbe',
  'Immobilien',
] as const;

export type SearchProfile = {
  user_id: string;
  full_name: string | null;
  roles: string[];
  exclude_terms: string[];
  location: string | null;
  lat?: number | null;
  lon?: number | null;
  /** weitere Suchorte (bis zu 2), gleicher Umkreis */
  extra_locations?: { name: string; lat: number | null; lon: number | null }[];
  radius_km: number;
  experience_levels: ExperienceLevel[];
  entry_kinds: EntryKind[];
  include_agencies?: boolean;
  fields: string[];
  industries: string[];
  wish_companies: string[];
  frequency: Frequency;
  next_scan_at: string | null;
  last_scan_at: string | null;
  /** letzter und vorletzter Besuch der Stellen-Seite ("Neu" seit dem vorigen Besuch) */
  last_visit_at?: string | null;
  prev_visit_at?: string | null;
};

export type Subscription = {
  user_id: string;
  status: string;
  /** Mail-Rhythmus, vom Nutzer gewählt */
  frequency: Frequency | null;
  /** Abo: "quartal" (3 Monate fest) oder "monat" */
  plan?: 'quartal' | 'monat' | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  stripe_customer_id: string | null;
  comp?: boolean;
};

export type Scan = {
  id: string;
  kind: 'start' | 'regular';
  status: 'queued' | 'running' | 'done' | 'failed';
  step: number;
  employers_found: number;
  pages_read: number;
  pages_total: number;
  postings_found: number;
  error: string | null;
  phase: string | null;
  created_at: string;
  finished_at: string | null;
};

export type Posting = {
  url: string;
  company: string;
  title: string;
  location: string | null;
  posted_date: string | null;
  first_seen: string;
  link_url: string | null;
  employer_id: string | null;
  lat?: number | null;
  lon?: number | null;
  gone_at?: string | null;
  employers: { logo_url: string | null; website: string | null } | null;
};

export type UserPosting = {
  posting_url: string;
  status: 'neu' | 'gesehen' | 'gemerkt' | 'ausgeblendet';
  match_note: string | null;
  origin: 'startscan' | 'scan';
  found_at: string;
  postings: Posting | null;
};

export type CareersStatus = 'queued' | 'searching' | 'checking' | 'ok' | 'missing' | 'error';

export type CompanyRow = {
  employer_id: string;
  origin: 'scan' | 'manual';
  active: boolean;
  distance_km: number | null;
  careers_url: string | null;
  careers_status: CareersStatus;
  careers_note: string | null;
  found_via: string | null;
  created_at: string;
  employers: { name: string; city: string | null; website: string | null; logo_url: string | null } | null;
};

export const POSTING_SELECT =
  'posting_url, status, match_note, origin, found_at, postings(url, link_url, company, title, location, posted_date, first_seen, employer_id, lat, lon, gone_at, employers(logo_url, website))';

/** Wie POSTING_SELECT, aber nur Zeilen mit Stelle (zum Filtern nach postings.gone_at). */
export const POSTING_SELECT_INNER = POSTING_SELECT.replace('postings(', 'postings!inner(');

export const COMPANY_SELECT =
  'employer_id, origin, active, distance_km, careers_url, careers_status, careers_note, found_via, created_at, employers(name, city, website, logo_url)';
