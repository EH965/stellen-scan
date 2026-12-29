-- KI-Suche nach Firmen und Karriereseiten im zentralen Abruf statt im Abendlauf (2026-12-29).
-- careers_repair_tries: vergebliche Suchen nach der Karriereseite; nach 3 sucht der Scan nicht weiter. Wird die Seite
--   wieder fehlerfrei gelesen, zählt es von vorn.
-- careers_site_checked_at: letzte kostenlose Suche über die Webseite der Firma (ohne KI).
-- research_at: letzte wöchentliche KI-Suche nach neuen Firmen für dieses Profil. Schreibt nur der Scan (service_role).

alter table public.employers
  add column if not exists careers_repair_tries smallint not null default 0,
  add column if not exists careers_site_checked_at timestamptz;
alter table public.search_profiles
  add column if not exists research_at timestamptz;
