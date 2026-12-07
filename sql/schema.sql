-- Tabelle für alle Stellen, die der Crawler je gesehen hat
create table if not exists public.crawler_jobs (
  url          text primary key,
  company      text not null,
  title        text not null,
  title_norm   text,
  location     text,
  posted_date  date,
  source       text,
  status       text,
  reported     boolean default false,
  first_seen   timestamptz default now(),
  last_seen    timestamptz default now()
);
create index if not exists crawler_jobs_company_idx on public.crawler_jobs (lower(company), title_norm);
alter table public.crawler_jobs enable row level security;

-- Zustand je Firma
alter table public.companies add column if not exists crawler_status text;
alter table public.companies add column if not exists crawler_count integer;
alter table public.companies add column if not exists crawler_checked_at timestamptz;
alter table public.companies add column if not exists crawler_baseline_at timestamptz;
