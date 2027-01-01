-- Stellen-Scan: Schema für die Webseite mit Nutzerkonten und Abos.
-- Für ein NEUES Supabase-Projekt gedacht. Die Namen überschneiden sich nicht mit dem
-- persönlichen Scan (companies, crawler_jobs, seen_jobs), es läuft aber auch daneben.
-- Ausführen: Supabase → SQL Editor → gesamten Inhalt einfügen → Run.

-- ---------------------------------------------------------------- Suchprofil je Nutzer
create table if not exists public.search_profiles (
  user_id             uuid primary key references auth.users (id) on delete cascade,
  full_name           text,
  roles               text[] not null default '{}',        -- gesuchte Rollen, z. B. {"Konstrukteur","Mechanical Engineer"}
  exclude_terms       text[] not null default '{}',        -- Wörter, die eine Stelle ausschließen
  location            text,                                 -- Ort oder PLZ, Mittelpunkt der Suche
  radius_km           integer not null default 25 check (radius_km between 5 and 200),
  include_entry_level boolean not null default false,       -- Praktika, Werkstudent, Trainee mitnehmen
  frequency           text not null default 'every3' check (frequency in ('daily', 'every3', 'weekly')),
  places              jsonb not null default '[]',          -- Orte im Umkreis (vom Startscan), [{ "ort": "...", "km": 12 }]
  next_scan_at        timestamptz,
  last_scan_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------- Abo (nur vom Stripe-Webhook geschrieben)
create table if not exists public.subscriptions (
  user_id                uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id     text unique,
  stripe_subscription_id text unique,
  status                 text not null default 'none',      -- Stripe-Status: active, trialing, past_due, canceled …
  price_id               text,
  frequency              text check (frequency in ('daily', 'every3', 'weekly')),
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  updated_at             timestamptz not null default now()
);

-- ---------------------------------------------------------------- Firmen (gemeinsamer Katalog)
create table if not exists public.employers (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  name_norm          text not null unique,
  careers_url        text,               -- Karriereseite; Arbeitsagentur-Suche als Rückfall
  city               text,
  plz                text,
  source             text not null default 'arbeitsagentur' check (source in ('arbeitsagentur', 'user', 'katalog')),
  crawler_kind       text,
  crawler_status     text,
  crawler_count      integer,
  crawler_checked_at timestamptz,
  baseline_at        timestamptz,        -- erster vollständiger Lauf: bestehende Stellen still gespeichert
  created_at         timestamptz not null default now()
);

-- ---------------------------------------------------------------- Stellen (gemeinsam, eine Zeile je URL)
create table if not exists public.postings (
  url          text primary key,
  employer_id  uuid references public.employers (id) on delete set null,
  company      text not null,
  title        text not null,
  title_norm   text,
  location     text,
  posted_date  date,
  source       text,
  distance_km  numeric,
  first_seen   timestamptz not null default now(),
  last_seen    timestamptz not null default now()
);
create index if not exists postings_employer_idx on public.postings (employer_id);
create index if not exists postings_last_seen_idx on public.postings (last_seen);

-- ---------------------------------------------------------------- Firmen je Nutzer
create table if not exists public.user_employers (
  user_id     uuid not null references auth.users (id) on delete cascade,
  employer_id uuid not null references public.employers (id) on delete cascade,
  origin      text not null default 'scan' check (origin in ('scan', 'manual')),
  active      boolean not null default true,
  distance_km numeric,
  created_at  timestamptz not null default now(),
  primary key (user_id, employer_id)
);
create index if not exists user_employers_employer_idx on public.user_employers (employer_id);

-- ---------------------------------------------------------------- Treffer je Nutzer
create table if not exists public.user_postings (
  user_id     uuid not null references auth.users (id) on delete cascade,
  posting_url text not null references public.postings (url) on delete cascade,
  status      text not null default 'neu' check (status in ('neu', 'gesehen', 'gemerkt', 'ausgeblendet')),
  origin      text not null default 'scan' check (origin in ('startscan', 'scan')),
  score       integer not null default 0,
  match_note  text,
  found_at    timestamptz not null default now(),
  notified_at timestamptz,
  primary key (user_id, posting_url)
);
create index if not exists user_postings_found_idx on public.user_postings (user_id, found_at desc);
create index if not exists user_postings_posting_idx on public.user_postings (posting_url);

-- ---------------------------------------------------------------- Scan-Läufe (für Fortschritt im Dashboard)
create table if not exists public.scans (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  kind            text not null default 'start' check (kind in ('start', 'regular')),
  status          text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  step            integer not null default 0,               -- 0 Profil, 1 Firmen, 2 Karriereseiten, 3 Auswahl, 4 Mail
  employers_found integer not null default 0,
  pages_read      integer not null default 0,
  pages_total     integer not null default 0,
  postings_found  integer not null default 0,
  error           text,
  created_at      timestamptz not null default now(),
  started_at      timestamptz,
  finished_at     timestamptz
);
create index if not exists scans_user_idx on public.scans (user_id, created_at desc);
create index if not exists scans_queued_idx on public.scans (status) where status = 'queued';

-- ---------------------------------------------------------------- Zeilenrechte
alter table public.search_profiles enable row level security;
alter table public.subscriptions   enable row level security;
alter table public.employers       enable row level security;
alter table public.postings        enable row level security;
alter table public.user_employers  enable row level security;
alter table public.user_postings   enable row level security;
alter table public.scans           enable row level security;

create policy "eigenes Profil lesen" on public.search_profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy "eigenes Profil anlegen" on public.search_profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "eigenes Profil ändern" on public.search_profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "eigenes Abo lesen" on public.subscriptions for select to authenticated using ((select auth.uid()) = user_id);
create policy "Firmen lesen" on public.employers for select to authenticated using (true);
create policy "Stellen lesen" on public.postings for select to authenticated using (true);
create policy "eigene Firmen lesen" on public.user_employers for select to authenticated using ((select auth.uid()) = user_id);
create policy "eigene Firmen schalten" on public.user_employers for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "eigene Treffer lesen" on public.user_postings for select to authenticated using ((select auth.uid()) = user_id);
create policy "eigene Treffer markieren" on public.user_postings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "eigene Scans lesen" on public.scans for select to authenticated using ((select auth.uid()) = user_id);

-- Schreiben nur über den Server (Service-Key). Nutzer dürfen nur ihr Profil (ohne Frequenz und Termine),
-- den Status ihrer Treffer und das An/Aus ihrer Firmen ändern.
revoke insert, update, delete on public.subscriptions, public.employers, public.postings, public.user_employers, public.user_postings, public.scans from anon, authenticated;
revoke insert, update, delete on public.search_profiles from anon;
revoke update on public.search_profiles from authenticated;
grant update (full_name, roles, exclude_terms, location, radius_km, include_entry_level, updated_at) on public.search_profiles to authenticated;
revoke insert on public.search_profiles from authenticated;
grant insert (user_id, full_name, roles, exclude_terms, location, radius_km, include_entry_level, updated_at) on public.search_profiles to authenticated;
grant update (status) on public.user_postings to authenticated;
grant update (active) on public.user_employers to authenticated;

-- ---------------------------------------------------------------- Erweiterung: Live-Firmenliste und Berufserfahrung
alter table public.search_profiles
  add column if not exists experience text check (experience in ('einstieg', '1-3', '3-5', '5-10', '10+')),
  add column if not exists lat double precision,   -- Mittelpunkt der Suche (vom Scan ermittelt)
  add column if not exists lon double precision;

alter table public.employers
  add column if not exists website text,
  add column if not exists logo_url text;
alter table public.employers drop constraint if exists employers_source_check;
alter table public.employers add constraint employers_source_check
  check (source in ('arbeitsagentur', 'user', 'katalog', 'osm', 'ki'));

-- Karriereseite je Nutzer und Firma; careers_status steuert Häkchen und X in der Liste
alter table public.user_employers
  add column if not exists careers_url text,
  add column if not exists careers_status text not null default 'queued'
    check (careers_status in ('queued', 'searching', 'checking', 'ok', 'missing', 'error')),
  add column if not exists careers_note text,
  add column if not exists found_via text,         -- arbeitsagentur, osm, ki, manual
  add column if not exists updated_at timestamptz not null default now();
create index if not exists user_employers_user_created_idx on public.user_employers (user_id, created_at);

alter table public.scans add column if not exists phase text;  -- Text der aktuellen Tätigkeit

grant update (experience) on public.search_profiles to authenticated;
grant insert (experience) on public.search_profiles to authenticated;

-- ---------------------------------------------------------------- Branchen, verlangte Erfahrung, Firmenkatalog
alter table public.search_profiles
  add column if not exists experience_levels text[] not null default '{}'
    check (experience_levels <@ array['0-3', '3-5', '5-10', '10+']::text[]),
  add column if not exists industries text[] not null default '{}',
  add column if not exists wish_companies text[] not null default '{}',
  add column if not exists company_sizes text[] not null default '{}'
    check (company_sizes <@ array['startup', 'mittelstand', 'konzern']::text[]),
  add column if not exists role_variants text[] not null default '{}';  -- vom Worker (KI) gesetzt
alter table public.search_profiles drop column if exists experience;
grant update (experience_levels, industries, wish_companies, company_sizes) on public.search_profiles to authenticated;
grant insert (experience_levels, industries, wish_companies, company_sizes) on public.search_profiles to authenticated;

alter table public.employers
  add column if not exists lat double precision,
  add column if not exists lon double precision,
  add column if not exists industries text[] not null default '{}',
  add column if not exists size text check (size in ('startup', 'mittelstand', 'konzern')),
  add column if not exists wikidata_id text;
alter table public.employers drop constraint if exists employers_source_check;
alter table public.employers add constraint employers_source_check
  check (source in ('arbeitsagentur', 'user', 'katalog', 'osm', 'ki', 'wikidata', 'top'));
create index if not exists employers_lat_lon on public.employers (lat, lon);

-- Gemeinsamer Firmenkatalog: welche Region und Branche schon recherchiert wurde (nur der Worker liest und schreibt)
create table if not exists public.catalog_runs (
  id          uuid primary key default gen_random_uuid(),
  industry    text not null,
  lat         double precision not null,
  lon         double precision not null,
  radius_km   integer not null,
  employers   integer not null default 0,
  created_at  timestamptz not null default now()
);
alter table public.catalog_runs enable row level security;
revoke all on public.catalog_runs from anon, authenticated;
create index if not exists catalog_runs_industry on public.catalog_runs (industry, created_at desc);

-- Link zur Originalanzeige (z. B. bei Stellen aus der Jobbörse die Anzeige der Firma)
alter table public.postings add column if not exists link_url text;

-- KI-Urteil je Person und Stelle: passt sie zur Person? Damit regelmäßige Läufe nur neue Stellen prüfen.
-- Nur der Scan-Worker (Service-Rolle) liest und schreibt; RLS an, keine Policies.
create table if not exists public.posting_verdicts (
  user_id     uuid not null references auth.users (id) on delete cascade,
  posting_url text not null,
  fits        boolean not null,
  reason      text,
  checked_at  timestamptz not null default now(),
  primary key (user_id, posting_url)
);
alter table public.posting_verdicts enable row level security;
revoke all on public.posting_verdicts from anon, authenticated;

-- Einstiegsstellen, Berufsfelder und Paywall (Dezember 2026)

-- Suchprofil: Werkstudent, Praktikum, Abschlussarbeit, Trainee als eigene Auswahl; Berufsfelder
alter table public.search_profiles add column if not exists entry_kinds text[] not null default '{}';
alter table public.search_profiles drop constraint if exists search_profiles_entry_kinds_check;
alter table public.search_profiles add constraint search_profiles_entry_kinds_check
  check (entry_kinds <@ array['werkstudent', 'praktikum', 'abschlussarbeit', 'trainee']);
update public.search_profiles set entry_kinds = array['werkstudent', 'praktikum', 'abschlussarbeit', 'trainee']
  where include_entry_level and entry_kinds = '{}';
grant insert (entry_kinds), update (entry_kinds) on public.search_profiles to authenticated;
alter table public.search_profiles add column if not exists fields text[] not null default '{}';

-- Stellen: einmal für alle Nutzer eingeordnet (Berufsfeld und Art der Stelle)
alter table public.postings add column if not exists field text;
alter table public.postings add column if not exists kind text;
alter table public.postings add column if not exists classified_at timestamptz;
-- Aus dem Anzeigentext, einmal je Stelle für alle Nutzer: verlangte Jahre (-1 = nicht erkennbar) und ein Satz zur Tätigkeit
alter table public.postings add column if not exists req_years smallint;
alter table public.postings add column if not exists summary text;
alter table public.postings add column if not exists details_at timestamptz;
-- Koordinaten für die Karte: aus der Jobbörse, sonst der Ort umgerechnet, sonst der Standort der Firma
alter table public.postings add column if not exists lat double precision;
alter table public.postings add column if not exists lon double precision;
-- Anzeige einmal auf strukturierte Daten (JSON-LD JobPosting) geprüft, um den Ort nachzulesen (saas.detail_places)
alter table public.postings add column if not exists detail_checked_at timestamptz;
create index if not exists postings_detail_todo on public.postings (last_seen desc)
  where lat is null and detail_checked_at is null;
create table if not exists public.geo_places (    -- schon umgerechnete Orte (Nominatim: eine Anfrage pro Sekunde)
  name       text primary key,
  lat        double precision,
  lon        double precision,
  checked_at timestamptz not null default now()
);
alter table public.geo_places enable row level security;

-- Freizugang ohne Stripe (z. B. Gründer, Tester)
alter table public.subscriptions add column if not exists comp boolean not null default false;
-- Abo-Modell ab 2026-12-20: "monat" (14,90 €) oder "quartal" (8,90 €/Monat, 3 Monate fest); frequency = Mail-Rhythmus, vom Nutzer wählbar
alter table public.subscriptions add column if not exists plan text check (plan in ('monat', 'quartal'));

-- Paywall: gesperrte Zeilen liefert die Datenbank nur an Abonnenten aus
alter table public.user_postings add column if not exists locked boolean not null default false;
alter table public.user_employers add column if not exists locked boolean not null default false;
alter table public.postings add column if not exists gone_at timestamptz;

create or replace function public.is_premium(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.subscriptions s
                 where s.user_id = uid and (s.comp or s.status in ('active', 'trialing')));
$$;
revoke all on function public.is_premium(uuid) from public, anon;
grant execute on function public.is_premium(uuid) to authenticated;

-- Wie viele Stellen und Firmen für die eigene Person gesperrt sind (für "X weitere im Abo")
create or replace function public.locked_counts() returns table (postings bigint, employers bigint)
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.user_postings p join public.postings j on j.url = p.posting_url
            where p.user_id = auth.uid() and p.locked and p.status <> 'ausgeblendet'
            and j.gone_at is null and not public.is_premium(auth.uid())),
         (select count(*) from public.user_employers e where e.user_id = auth.uid() and e.locked and e.active
            and not public.is_premium(auth.uid()));
$$;
revoke all on function public.locked_counts() from public, anon;
grant execute on function public.locked_counts() to authenticated;

drop policy if exists "eigene Treffer lesen" on public.user_postings;
create policy "eigene Treffer lesen" on public.user_postings for select to authenticated
  using ((select auth.uid()) = user_id and (not locked or public.is_premium((select auth.uid()))));
drop policy if exists "eigene Firmen lesen" on public.user_employers;
create policy "eigene Firmen lesen" on public.user_employers for select to authenticated
  using ((select auth.uid()) = user_id and (not locked or public.is_premium((select auth.uid()))));

-- Nur freigegebene eigene Treffer bzw. zugehörige Firmen über die Browser-API lesen.
drop policy if exists "Stellen lesen" on public.postings;
create policy "Stellen lesen" on public.postings for select to authenticated
  using (exists (select 1 from public.user_postings p
                 where p.user_id = (select auth.uid()) and p.posting_url = postings.url));
drop policy if exists "Firmen lesen" on public.employers;
create policy "Firmen lesen" on public.employers for select to authenticated
  using (exists (select 1 from public.user_employers e
                 where e.user_id = (select auth.uid()) and e.employer_id = employers.id)
      or exists (select 1 from public.postings j join public.user_postings p on p.posting_url = j.url
                 where p.user_id = (select auth.uid()) and j.employer_id = employers.id));

-- Nutzer dürfen nur Status bzw. aktiv ändern, nicht die Sperre
revoke update on public.user_postings from authenticated, anon;
grant update (status) on public.user_postings to authenticated;
revoke update on public.user_employers from authenticated, anon;
grant update (active) on public.user_employers to authenticated;

-- Exa: atomarer, globaler Monatszähler (identisch zur Migration 20270101_exa_free_budget.sql).
create table if not exists public.exa_monthly_usage (
  month_start date primary key,
  attempts integer not null check (attempts between 0 and 2000)
);
alter table public.exa_monthly_usage enable row level security;
revoke all on table public.exa_monthly_usage from public, anon, authenticated;
create or replace function public.reserve_exa_search() returns boolean
language plpgsql security definer set search_path = '' as $$
declare reserved integer;
begin
  insert into public.exa_monthly_usage as quota (month_start, attempts)
    values (date_trunc('month', timezone('UTC', now()))::date, 1)
  on conflict (month_start) do update set attempts = quota.attempts + 1
    where quota.attempts < 2000
  returning attempts into reserved;
  return reserved is not null;
end;
$$;
revoke all on function public.reserve_exa_search() from public, anon, authenticated;
grant execute on function public.reserve_exa_search() to service_role;

-- ---------------------------------------------------------------- Kontakt und Kündigung (§ 312k BGB)
create table if not exists public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text not null,
  email       text not null,
  message     text not null,
  ip_hash     text
);

create table if not exists public.cancellations (
  id            uuid primary key default gen_random_uuid(),
  received_at   timestamptz not null default now(),
  name          text not null,
  email         text not null,
  kind          text not null check (kind in ('ordentlich', 'ausserordentlich')),
  reason        text,
  wanted_date   date,               -- null = zum nächstmöglichen Zeitpunkt
  details       text,
  user_id       uuid references auth.users (id) on delete set null,
  effective_at  timestamptz,        -- Vertragsende, wenn automatisch umgesetzt
  status        text not null default 'received' check (status in ('received', 'applied', 'no_contract', 'manual', 'error')),
  ip_hash       text
);

alter table public.contact_messages enable row level security;
alter table public.cancellations   enable row level security;
-- keine Policies: nur der Server (Service-Rolle) liest und schreibt

create index if not exists cancellations_ip_idx on public.cancellations (ip_hash, received_at);
create index if not exists contact_messages_ip_idx on public.contact_messages (ip_hash, created_at);

-- Bewerbungen für das Creator-Programm (/creator, 2026-12-20); nur der Server liest und schreibt
create table if not exists public.creator_applications (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text not null,
  email       text not null,
  platforms   text[] not null default '{}',
  profiles    text not null,
  message     text,
  status      text not null default 'neu' check (status in ('neu', 'angenommen', 'abgelehnt')),
  ip_hash     text
);
alter table public.creator_applications enable row level security;
revoke all on public.creator_applications from anon, authenticated;
create index if not exists creator_applications_ip_idx on public.creator_applications (ip_hash, created_at);
-- Partnerprogramm (2026-12-20): Reichweite, Themen und Wunsch-Code aus der Bewerbung
alter table public.creator_applications add column if not exists followers text;
alter table public.creator_applications add column if not exists niche text;
alter table public.creator_applications add column if not exists code_wish text;

create or replace function public.user_id_by_email(p_email text)
returns uuid language sql stable security definer set search_path = '' as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1;
$$;
revoke all on function public.user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.user_id_by_email(text) to service_role;

-- KI-Rettung von Karriereseiten ohne erkannte Stellen: Ergebnis je Seite und Textstand, damit dieselbe
-- unveränderte Seite nicht bei jedem Lauf erneut von der KI gelesen wird (2026-12-07)
create table if not exists public.page_checks (
  url          text primary key,
  text_hash    text not null,
  verdict      text not null check (verdict in ('jobs', 'listing', 'none', 'unclear')),
  jobs         jsonb,
  listing_url  text,
  checked_at   timestamptz not null default now()
);
alter table public.page_checks enable row level security;
-- keine Policies: nur der Worker (Service-Rolle)

-- Wann zuletzt versucht wurde, eine fehlende oder kaputte Karriereseite neu zu finden
alter table public.employers add column if not exists careers_repair_at timestamptz;
-- Vergebliche KI-Suchen danach (nach 3 ist Schluss) und letzte kostenlose Suche über die Webseite der Firma
alter table public.employers add column if not exists careers_repair_tries smallint not null default 0;
alter table public.employers add column if not exists careers_site_checked_at timestamptz;
-- Letzte wöchentliche KI-Suche nach neuen Firmen für dieses Profil
alter table public.search_profiles add column if not exists research_at timestamptz;
-- Bis wann neue Firmen im gemeinsamen Katalog für diesen Nutzer schon geprüft sind
alter table public.search_profiles add column if not exists catalog_seen_at timestamptz;
-- "Neu" im Dashboard = seit dem vorigen Besuch dazugekommen; nur der Server schreibt (Service-Rolle)
alter table public.search_profiles add column if not exists last_visit_at timestamptz;
alter table public.search_profiles add column if not exists prev_visit_at timestamptz;
