-- Exa Starter: höchstens 2000 SuchVERSUCHE im UTC-Kalendermonat, global für alle Worker.
-- Lite, bis 10 Ergebnisse: nach aktueller Preisliste ca. 8 USD, Reserve zum 10-USD-Guthaben.
begin;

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

commit;
