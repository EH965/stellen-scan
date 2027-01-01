-- Rollback: alle eigenen Ergebnisse sichtbar wie bei 20261219_kostenlos_alles_sichtbar.
-- locked-Werte bewusst behalten, damit die Freigabe später wieder rückgängig gemacht werden kann.
begin;
drop policy if exists "eigene Treffer lesen" on public.user_postings;
create policy "eigene Treffer lesen" on public.user_postings for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "eigene Firmen lesen" on public.user_employers;
create policy "eigene Firmen lesen" on public.user_employers for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "Stellen lesen" on public.postings;
create policy "Stellen lesen" on public.postings for select to authenticated using (true);
drop policy if exists "Firmen lesen" on public.employers;
create policy "Firmen lesen" on public.employers for select to authenticated using (true);
create or replace function public.locked_counts() returns table (postings bigint, employers bigint)
language sql stable security definer set search_path = '' as $$
  select 0::bigint, 0::bigint;
$$;
revoke all on function public.locked_counts() from public, anon;
grant execute on function public.locked_counts() to authenticated;
commit;
