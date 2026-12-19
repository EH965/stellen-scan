-- Kostenlos sieht alles: Stellen und Firmen aus dem Startscan sind nicht mehr gesperrt (2026-12-19).
-- Erst ausrollen, wenn Webseite und Scanner mit der neuen Abo-Struktur live gehen. Rückweg: *_down.sql.
-- Die Spalte "locked" bleibt (älterer Code schreibt sie noch); sie hat nur keine Wirkung mehr.

drop policy if exists "eigene Treffer lesen" on public.user_postings;
create policy "eigene Treffer lesen" on public.user_postings
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "eigene Firmen lesen" on public.user_employers;
create policy "eigene Firmen lesen" on public.user_employers
  for select to authenticated using ((select auth.uid()) = user_id);

-- Nichts mehr gesperrt: Zähler liefern 0 (das Dashboard zeigt dann keinen Platzhalter)
create or replace function public.locked_counts()
 returns table(postings bigint, employers bigint)
 language sql stable security definer set search_path to ''
as $$ select 0::bigint, 0::bigint; $$;

update public.user_postings set locked = false where locked;
update public.user_employers set locked = false where locked;
