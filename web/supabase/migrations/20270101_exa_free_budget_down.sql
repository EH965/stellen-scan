-- Exa-Aufrufe abschalten; bisherigen Monatsverbrauch aus Sicherheitsgründen erhalten.
begin;
revoke execute on function public.reserve_exa_search() from service_role;
commit;
