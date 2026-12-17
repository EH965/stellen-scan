-- Macht 20261217_bewerben.sql rückgängig. Bestehende Tabellen bleiben unberührt.
-- Dateien im Bucket "unterlagen" unter <user_id>/vorlage/ und <user_id>/bewerbungen/ vorher im Supabase-Speicher
-- löschen, wenn sie nicht mehr gebraucht werden (die Ordner lebenslauf/ und anschreiben/ gehören zum Konto-Bereich
-- und bleiben).
drop table if exists public.applications;
drop table if exists public.application_docs;
