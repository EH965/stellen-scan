import 'server-only';
/**
 * Schalter und Grenzen für "Mit KI bewerben".
 *  BEWERBEN_AKTIV=1        Funktion an. Aus/fehlt: Button und Vorlage unsichtbar, alle neuen Adressen antworten 404.
 *  BEWERBEN_NUR_FUER=a,b   optional: nur diese Nutzer-IDs (Beta-Test auf der Live-Seite)
 * Wie viele Anschreiben je Kalendermonat ein Abo enthält, steht in lib/plans.ts (letters: 30 bzw. 50; kostenlos 0).
 * Ohne Abo gibt es FREE_TRIAL_LETTERS Probe-Anschreiben insgesamt (nicht je Monat), damit man es ausprobieren kann.
 * Test-Anschreiben zu Anschreiben 1 zählen nicht.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { ACTIVE_STATUSES, FREE_TRIAL_LETTERS, PLANS, planFor } from '@/lib/plans';

export const BUCKET = 'unterlagen';

export function featureOn(): boolean {
  return process.env.BEWERBEN_AKTIV === '1';
}

export function enabledFor(userId: string | null | undefined): boolean {
  if (!featureOn() || !userId) return false;
  const only = (process.env.BEWERBEN_NUR_FUER ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return !only.length || only.includes(userId);
}

/** Öffentlich an (für alle, nicht nur Beta-Tester): dann stehen die Anschreiben auch in den Abo-Karten. */
export function lettersPublic(): boolean {
  return featureOn() && !(process.env.BEWERBEN_NUR_FUER ?? '').trim();
}

export function planNames(): string {
  return PLANS.filter((p) => p.letters > 0).map((p) => p.name).join(' oder ');
}

/** Anschreiben je Monat im Abo des Nutzers; 0 = keins (kostenlos). Freizugang (comp): wie sein Abo, sonst das Maximum. */
export async function letterQuota(service: SupabaseClient, userId: string): Promise<number> {
  const { data } = await service.from('subscriptions').select('status, frequency, comp').eq('user_id', userId).maybeSingle();
  if (!data) return 0;
  const plan = planFor(data.frequency);
  if (data.comp) return plan?.letters || Math.max(...PLANS.map((p) => p.letters));
  return ACTIVE_STATUSES.includes(data.status) ? (plan?.letters ?? 0) : 0;
}

/** Übrige Probe-Anschreiben ohne Abo (insgesamt, Test-Anschreiben und Fehlschläge zählen nicht). */
export async function trialLeft(service: SupabaseClient, userId: string): Promise<number> {
  const { count } = await service
    .from('applications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_test', false)
    .neq('status', 'failed');
  return Math.max(0, FREE_TRIAL_LETTERS - (count ?? 0));
}

/** Darf der Nutzer Anschreiben erstellen (und Anschreiben 1 einrichten)? Abo mit Anschreiben oder Probe übrig. */
export async function entitled(service: SupabaseClient, userId: string): Promise<boolean> {
  return (await letterQuota(service, userId)) > 0 || (await trialLeft(service, userId)) > 0;
}

/** Fertige Anschreiben im laufenden Kalendermonat (deutsche Zeit grob: UTC-Monatsanfang reicht für ein Limit). */
export async function usedThisMonth(service: SupabaseClient, userId: string): Promise<number> {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const { count } = await service
    .from('applications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_test', false)
    .neq('status', 'failed')
    .gte('created_at', start);
  return count ?? 0;
}

/** Kurzes Protokoll ohne Inhalte: nur Vorgang (gekürzt), Schritt, Dauer, Tokens. */
export function logStep(id: string, step: string, fields: Record<string, string | number | null | undefined>) {
  const extra = Object.entries(fields).map(([k, v]) => `${k}=${v ?? '-'}`).join(' ');
  console.info(`[bewerben] ${id.slice(0, 8)} ${step} ${extra}`);
}
