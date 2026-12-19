-- Rückweg zu 20261219_kostenlos_alles_sichtbar.sql: Sperre ohne Abo wie vorher. Bereits entsperrte Zeilen bleiben
-- sichtbar (welche gesperrt waren, ist nicht mehr bekannt); neue Startscans sperren wieder, wenn LOCK_FREE = True.

drop policy if exists "eigene Treffer lesen" on public.user_postings;
create policy "eigene Treffer lesen" on public.user_postings
  for select to authenticated using (((select auth.uid()) = user_id) and ((not locked) or public.is_premium((select auth.uid()))));

drop policy if exists "eigene Firmen lesen" on public.user_employers;
create policy "eigene Firmen lesen" on public.user_employers
  for select to authenticated using (((select auth.uid()) = user_id) and ((not locked) or public.is_premium((select auth.uid()))));

create or replace function public.locked_counts()
 returns table(postings bigint, employers bigint)
 language sql stable security definer set search_path to ''
as $$
  select (select count(*) from public.user_postings p where p.user_id = auth.uid() and p.locked
            and p.status <> 'ausgeblendet' and not public.is_premium(auth.uid())),
         (select count(*) from public.user_employers e where e.user_id = auth.uid() and e.locked and e.active
            and not public.is_premium(auth.uid()));
$$;
