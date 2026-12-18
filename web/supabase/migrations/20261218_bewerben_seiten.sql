-- Mit KI bewerben: Seitenzahl von Anschreiben 1 (neue Anschreiben werden höchstens so lang, maximal zwei Seiten).
-- Nur additiv; geschrieben wird ausschließlich vom Server (Service-Key), daher kein GRANT an authenticated.
-- Rückweg: alter table public.application_docs drop column if exists pages;
alter table public.application_docs add column if not exists pages smallint;
