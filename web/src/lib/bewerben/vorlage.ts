import 'server-only';
/**
 * Layout-Vorlage: hochladen (nur .docx), einmalig analysieren (Absätze, KI-Rollen, Prüfung), vom Nutzer bestätigen
 * oder korrigieren lassen, entfernen. Gespeichert in application_docs (kind = 'vorlage') und im Bucket unter
 * <user_id>/vorlage/.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { assignRoles, type Usage } from './ai';
import { BUCKET, logStep } from './config';
import { Docx } from './docx/ooxml';
import { usedFonts } from './docx/fonts';
import { ROLES, budgetChars, checkTemplate, fixedRoles, toTemplateParas, type Check, type Role, type TemplatePara } from './docx/template';
import { pdfPages } from './extract';
import { docxToPdf, pdfServiceUrl } from './pdf';
import { UserError } from './jobs';
import { removeFolder, type DocRow } from './store';

export const MAX_BYTES = 5 * 1024 * 1024;
const MAX_PARAS = 300;

export type TemplateView = {
  name: string;
  paragraphs: TemplatePara[];
  checks: Check[];
  budget: number;
  confirmed: boolean;
};

export function templateView(r: DocRow): TemplateView {
  return {
    name: r.path.split('/').pop()!.replace(/^\d{10,}-/, ''),
    paragraphs: r.template ?? [],
    checks: r.checks ?? [],
    budget: r.budget_chars ?? 0,
    confirmed: Boolean(r.confirmed_at),
  };
}

function safeName(name: string) {
  const map: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' };
  const base = name.replace(/[äöüÄÖÜß]/g, (c) => map[c]).replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-');
  return base.replace(/^[-.]+/, '').slice(-80) || 'vorlage.docx';
}

/** Seiten der Vorlage: aus dem PDF-Dienst, sonst aus den Dokumenteigenschaften von Word. */
async function templatePages(docx: Docx, bytes: Uint8Array): Promise<number | null> {
  if (pdfServiceUrl()) {
    try {
      return await pdfPages(await docxToPdf(bytes, 30_000));
    } catch {
      // weiter mit den Angaben von Word
    }
  }
  const app = await docx.zip.file('docProps/app.xml')?.async('string');
  const m = app?.match(/<Pages>(\d+)<\/Pages>/);
  return m ? Number(m[1]) : null;
}

export async function analyze(bytes: Uint8Array): Promise<{ paragraphs: TemplatePara[]; checks: Check[]; budget: number; fonts: string[]; pages: number | null; usage: Usage }> {
  let docx: Docx;
  try {
    docx = await Docx.load(bytes);
  } catch {
    throw new UserError('Die Datei ließ sich nicht als Word-Dokument öffnen. Bitte speichere sie in Word als .docx.');
  }
  const paras = docx.paragraphs();
  if (!paras.some((p) => p.text.trim())) throw new UserError('In dem Anschreiben steht kein Text.');
  if (paras.length > MAX_PARAS) throw new UserError('Das Dokument ist sehr lang. Bitte lade ein einseitiges Anschreiben hoch.');
  const roles: Record<string, Role> = {};
  const fixed = fixedRoles(paras);
  const open = paras.filter((p) => !fixed[p.id]);
  const { roles: ai, usage } = await assignRoles(open);
  Object.assign(roles, ai, fixed);
  const paragraphs = toTemplateParas(paras, roles);
  const fonts = await usedFonts(docx);
  const pages = await templatePages(docx, bytes);
  const checks = withBudgetCheck(checkTemplate(paragraphs, { pages, fonts }), budgetChars(paragraphs));
  return { paragraphs, checks, budget: budgetChars(paragraphs), fonts, pages, usage };
}

/**
 * Gespeichertes Anschreiben 1 an die heutigen Regeln anpassen, ohne den Nutzer zu fragen: Absätze, die nach den festen
 * Regeln bleiben (z. B. Bildunterschriften), werden "bleibt", und eine fehlende Seitenzahl wird nachgetragen.
 * Andere Zuordnungen des Nutzers bleiben unverändert. Fehler hier blockieren nie ein Anschreiben.
 */
export async function refreshTemplate(service: SupabaseClient, row: DocRow): Promise<void> {
  if (!row.template?.length) return;
  try {
    const { data: blob } = await service.storage.from(BUCKET).download(row.path);
    if (!blob) return;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const docx = await Docx.load(bytes);
    const fixed = fixedRoles(docx.paragraphs());
    let changed = false;
    const paragraphs = row.template.map((p) => {
      if (!fixed[p.id] || p.role === 'fix') return p;
      changed = true;
      return { ...p, role: 'fix' as Role };
    });
    let pages = row.pages;
    if (pages == null) {
      pages = await templatePages(docx, bytes);
      if (pages != null) changed = true;
    }
    if (!changed) return;
    const budget = budgetChars(paragraphs);
    const checks = withBudgetCheck(checkTemplate(paragraphs, { pages, fonts: await usedFonts(docx) }), budget);
    await service.from('application_docs').update({ template: paragraphs, checks, budget_chars: budget, pages }).eq('id', row.id);
  } catch (e) {
    console.error('[bewerben] Anschreiben 1 auffrischen:', e instanceof Error ? e.message : 'unbekannt');
  }
}

function withBudgetCheck(checks: Check[], budget: number): Check[] {
  if (budget > 0 && budget < 500) {
    return [...checks, { level: 'hinweis', text: `Der Brieftext von Anschreiben 1 ist mit ${budget} Zeichen sehr kurz. Das neue Anschreiben wird genauso kurz.` }];
  }
  return checks;
}

export async function uploadTemplate(service: SupabaseClient, userId: string, file: File): Promise<TemplateView> {
  const ext = file.name.toLowerCase().split('.').pop();
  if (ext !== 'docx') throw new UserError('Bitte lade Anschreiben 1 als Word-Datei (.docx) hoch. Damit dein Layout exakt erhalten bleibt, brauchen wir die Word-Datei.');
  if (file.size === 0 || file.size > MAX_BYTES) throw new UserError('Die Datei ist leer oder größer als 5 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.slice(0, 4)) !== 'PK\u0003\u0004') throw new UserError('Die Datei ist keine gültige Word-Datei (.docx).');
  const t0 = Date.now();
  const a = await analyze(bytes);

  const folder = `${userId}/vorlage`;
  const path = `${folder}/${Date.now()}-${safeName(file.name)}`;
  const store = service.storage.from(BUCKET);
  const { error } = await store.upload(path, bytes, { contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', upsert: false });
  if (error) throw new UserError('Das Hochladen hat nicht geklappt. Bitte noch einmal versuchen.', null, 500);
  // Es gibt genau eine Vorlage: alte Datei und Zeile weg
  const { data: old } = await store.list(folder, { limit: 100 });
  const stale = (old ?? []).filter((f) => f.id && `${folder}/${f.name}` !== path).map((f) => `${folder}/${f.name}`);
  if (stale.length) await store.remove(stale);
  await service.from('application_docs').delete().eq('user_id', userId).eq('kind', 'vorlage');
  const { data, error: insErr } = await service
    .from('application_docs')
        // Die Zuordnung der KI gilt sofort (ohne Fehler); geprüft wird am Test-Anschreiben, ändern geht jederzeit
    .insert({
      user_id: userId,
      kind: 'vorlage',
      path,
      text: a.paragraphs.map((p) => p.text.trim()).filter(Boolean).join('\n'),
      template: a.paragraphs,
      checks: a.checks,
      budget_chars: a.budget,
      pages: a.pages,
      confirmed_at: a.checks.some((c) => c.level === 'fehler') ? null : new Date().toISOString(),
    })
    .select('*')
    .single();
  if (insErr || !data) throw new UserError('Das Anschreiben ließ sich nicht speichern.', null, 500);
  logStep(String(data.id), 'vorlage', { ms: Date.now() - t0, absaetze: a.paragraphs.length, seiten: a.pages, tokens: `${a.usage.in}/${a.usage.out}` });
  return templateView(data as DocRow);
}

/** Zuordnung bestätigen oder korrigieren. Nur Rollen ändern sich; Text und IDs kommen aus der gespeicherten Analyse. */
export async function confirmTemplate(service: SupabaseClient, userId: string, roles: Record<string, string>): Promise<TemplateView> {
  const { data: row } = await service.from('application_docs').select('*').eq('user_id', userId).eq('kind', 'vorlage').maybeSingle();
  if (!row) throw new UserError('Anschreiben 1 nicht gefunden.', null, 404);
  const paragraphs = ((row.template ?? []) as TemplatePara[]).map((p) => {
    const r = roles[p.id];
    return (ROLES as readonly string[]).includes(r) ? { ...p, role: r as Role } : p;
  });
  const pages = (row.pages as number | null) ?? null;
  const docx = await service.storage.from(BUCKET).download(row.path);
  const fonts = docx.data ? await usedFonts(await Docx.load(new Uint8Array(await docx.data.arrayBuffer()))) : [];
  const budget = budgetChars(paragraphs);
  const checks = withBudgetCheck(checkTemplate(paragraphs, { pages, fonts }), budget);
  const ok = !checks.some((c) => c.level === 'fehler');
  const { data } = await service
    .from('application_docs')
    .update({ template: paragraphs, checks, budget_chars: budget, confirmed_at: ok ? new Date().toISOString() : null, updated_at: new Date().toISOString() })
    .eq('id', row.id)
    .select('*')
    .single();
  return templateView(data as DocRow);
}

export async function removeTemplate(service: SupabaseClient, userId: string) {
  await removeFolder(service, `${userId}/vorlage`);
  await service.from('application_docs').delete().eq('user_id', userId).eq('kind', 'vorlage');
}
