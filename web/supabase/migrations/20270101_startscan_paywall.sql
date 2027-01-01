-- Startscan-Paywall eindeutig wiederherstellen (auch wenn 20261219_kostenlos_alles_sichtbar noch aktiv ist).
-- Keine alten, bereits freigegebenen Treffer nachträglich sperren. Der Scanner setzt locked bei neuen Scans.
begin;

alter table public.user_postings add column if not exists locked boolean not null default false;
alter table public.user_employers add column if not exists locked boolean not null default false;
alter table public.postings add column if not exists gone_at timestamptz;

drop policy if exists "eigene Treffer lesen" on public.user_postings;
create policy "eigene Treffer lesen" on public.user_postings for select to authenticated
  using ((select auth.uid()) = user_id and (not locked or public.is_premium((select auth.uid()))));

drop policy if exists "eigene Firmen lesen" on public.user_employers;
create policy "eigene Firmen lesen" on public.user_employers for select to authenticated
  using ((select auth.uid()) = user_id and (not locked or public.is_premium((select auth.uid()))));

-- Den gesamten Katalog nicht direkt über die Browser-API ausliefern.
-- Öffentliche Job-Landingpages und der Scanner verwenden weiterhin den Service-Client.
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

-- Nur tatsächlich verfügbare, nicht ausgeblendete Ergebnisse zählen; keine künstlichen Upsell-Zahlen.
create or replace function public.locked_counts() returns table (postings bigint, employers bigint)
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.user_postings p
            join public.postings j on j.url = p.posting_url
            where p.user_id = auth.uid() and p.locked and p.status <> 'ausgeblendet'
              and j.gone_at is null and not public.is_premium(auth.uid())),
         (select count(*) from public.user_employers e where e.user_id = auth.uid() and e.locked and e.active
            and not public.is_premium(auth.uid()));
$$;
revoke all on function public.locked_counts() from public, anon;
grant execute on function public.locked_counts() to authenticated;

revoke update on public.user_postings from authenticated, anon;
grant update (status) on public.user_postings to authenticated;
revoke update on public.user_employers from authenticated, anon;
grant update (active) on public.user_employers to authenticated;

commit;
