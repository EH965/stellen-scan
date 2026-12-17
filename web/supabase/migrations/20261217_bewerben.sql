-- "Mit KI bewerben" (Dezember 2026): nur neue Tabellen, bestehende bleiben unberührt.
-- Rückgängig: 20261217_bewerben_down.sql
-- Dateien liegen im vorhandenen privaten Bucket "unterlagen": <user_id>/vorlage/ und <user_id>/bewerbungen/.

-- Unterlagen mit ausgelesenem Text: Lebenslauf, alte Anschreiben (Stil), Layout-Vorlage (Word)
create table if not exists public.application_docs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  kind          text not null check (kind in ('lebenslauf', 'anschreiben', 'vorlage')),
  path          text not null unique,          -- Pfad im Bucket "unterlagen"
  text          text,                          -- ausgelesener Text (null: nicht lesbar)
  template      jsonb,                         -- nur Vorlage: Absätze mit ID, Ort, Text und Rolle
  checks        jsonb,                         -- nur Vorlage: Hinweise der Plausibilitätsprüfung
  budget_chars  integer,                       -- nur Vorlage: Zeichen des bisherigen Brieftexts
  confirmed_at  timestamptz,                   -- nur Vorlage: Zuordnung vom Nutzer bestätigt
  preview_path  text,                          -- nur Vorlage: Test-Anschreiben als PDF
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists application_docs_user_idx on public.application_docs (user_id, kind);

-- Erzeugte Anschreiben, je Vorgang eine Zeile; der Ablauf läuft in Schritten (Stellenbeschreibung, Text, Dokument)
create table if not exists public.applications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  posting_url  text not null,
  is_test      boolean not null default false,  -- Test-Anschreiben zur Vorlage: zählt nicht zum Monatslimit
  status       text not null default 'running' check (status in ('running', 'input', 'done', 'failed')),
  step         smallint not null default 1,      -- 1 Stellenbeschreibung, 2 Anschreiben schreiben, 3 Dokument
  phase        text,
  error        text,
  job          jsonb,                            -- Firma, Ansprechpartner, Adresse, Titel, Referenznummer
  job_text     text,                             -- Stellenbeschreibung
  text_source  text,                             -- arbeitsagentur, anzeige, kurztext, manuell
  letter       jsonb,                            -- {betreff, anrede, absaetze[]}
  docx_path    text,
  pdf_path     text,
  pages        smallint,
  notice       text,                             -- Hinweis an den Nutzer (z. B. länger als eine Seite)
  tokens_in    integer not null default 0,
  tokens_out   integer not null default 0,
  cost_usd     numeric(10, 4),
  busy_until   timestamptz,                      -- Sperre gegen doppelte Schritte (Doppelklick, zwei Tabs)
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  finished_at  timestamptz
);
create index if not exists applications_user_idx on public.applications (user_id, created_at desc);
create index if not exists applications_user_posting_idx on public.applications (user_id, posting_url);

-- Jeder sieht nur seine eigenen Zeilen; geschrieben wird nur über den Server (Service-Rolle)
alter table public.application_docs enable row level security;
alter table public.applications     enable row level security;
create policy "eigene Unterlagen lesen" on public.application_docs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "eigene Anschreiben lesen" on public.applications for select to authenticated
  using ((select auth.uid()) = user_id);
revoke insert, update, delete, truncate on public.application_docs, public.applications from anon, authenticated;
revoke select on public.application_docs, public.applications from anon;
