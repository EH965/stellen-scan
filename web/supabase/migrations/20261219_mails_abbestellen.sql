-- Mails abbestellen (2026-12-19): ein Link in jeder Mail, ohne Anmeldung, über ein zufälliges Kennwort je Profil.
-- mail_off = true: keine Mails mehr. Ohne Abo wird dann auch nicht mehr gesucht (spart KI); mit Abo läuft die Suche
-- weiter und füllt nur das Dashboard. Im Abo-Bereich lässt sich das wieder einschalten (Webseite schreibt mail_off
-- mit Nutzerrechten, daher die Spaltenfreigabe).

alter table public.search_profiles
  add column if not exists mail_off boolean not null default false,
  add column if not exists unsubscribe_token uuid not null default gen_random_uuid();

create unique index if not exists search_profiles_unsubscribe_token_key on public.search_profiles (unsubscribe_token);

grant update (mail_off) on public.search_profiles to authenticated;
