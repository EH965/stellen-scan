import 'server-only';
/**
 * Unterlagen mit ausgelesenem Text (Tabelle application_docs) und die Layout-Vorlage. Dateien liegen im privaten
 * Bucket "unterlagen" (Ordner je Nutzer); Zugriff nur über den Server mit Service-Key nach Prüfung des Nutzers.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { BUCKET } from './config';
import { documentText } from './extract';
import type { Check, TemplatePara } from './docx/template';

export type DocRow = {
  id: string;
  kind: 'lebenslauf' | 'anschreiben' | 'vorlage';
  path: string;
  text: string | null;
  template: TemplatePara[] | null;
  checks: Check[] | null;
  budget_chars: number | null;
  /** Seiten von Anschreiben 1 (nur bei der Vorlage) */
  pages: number | null;
  confirmed_at: string | null;
  preview_path: string | null;
  created_at: string;
};

const KINDS = ['lebenslauf', 'anschreiben'] as const;

/** Text für hochgeladene Lebensläufe und Anschreiben nachziehen, Zeilen gelöschter Dateien entfernen.
 *  Läuft nach jedem Hochladen/Löschen und vor jedem Anschreiben; ein Fehler hier blockiert nie den Upload. */
export async function syncDocTexts(service: SupabaseClient, userId: string): Promise<void> {
  const store = service.storage.from(BUCKET);
  const { data: rows } = await service.from('application_docs').select('id, path').eq('user_id', userId).in('kind', [...KINDS]);
  const known = new Map((rows ?? []).map((r) => [r.path as string, r.id as string]));
  const present = new Set<string>();
  for (const kind of KINDS) {
    const { data: files } = await store.list(`${userId}/${kind}`, { limit: 100 });
    for (const f of (files ?? []).filter((x) => x.id)) {
      const path = `${userId}/${kind}/${f.name}`;
      present.add(path);
      if (known.has(path)) continue;
      const { data: blob } = await store.download(path);
      const text = blob ? await documentText(new Uint8Array(await blob.arrayBuffer()), f.name) : null;
      await service.from('application_docs').upsert({ user_id: userId, kind, path, text }, { onConflict: 'path' });
    }
  }
  const gone = [...known.entries()].filter(([p]) => !present.has(p)).map(([, id]) => id);
  if (gone.length) await service.from('application_docs').delete().in('id', gone);
}

export async function loadDocs(service: SupabaseClient, userId: string) {
  const { data } = await service
    .from('application_docs')
    .select('id, kind, path, text, template, checks, budget_chars, pages, confirmed_at, preview_path, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  const rows = (data ?? []) as DocRow[];
  const template = rows.find((r) => r.kind === 'vorlage') ?? null;
  // Stilvorbilder: Anschreiben 1 (die Vorlage) und die Anschreiben 2 und 3
  const letters = [template, ...rows.filter((r) => r.kind === 'anschreiben')].filter((r) => r?.text).map((r) => r!.text as string);
  return {
    cv: rows.find((r) => r.kind === 'lebenslauf') ?? null,
    letters: letters.slice(0, 3),
    template,
  };
}

/** Alle Dateien unter einem Ordner löschen (seitenweise, auch bei vielen erzeugten Anschreiben). */
export async function removeFolder(service: SupabaseClient, folder: string) {
  const store = service.storage.from(BUCKET);
  for (let i = 0; i < 50; i++) {
    const { data } = await store.list(folder, { limit: 1000 });
    const files = (data ?? []).filter((f) => f.id);
    if (!files.length) return;
    await store.remove(files.map((f) => `${folder}/${f.name}`));
  }
}
