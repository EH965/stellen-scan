revoke update (mail_off) on public.search_profiles from authenticated;
drop index if exists public.search_profiles_unsubscribe_token_key;
alter table public.search_profiles drop column if exists unsubscribe_token, drop column if exists mail_off;
