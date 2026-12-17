import 'server-only';
/**
 * Schalter und Grenzen für "Mit KI bewerben".
 *  BEWERBEN_AKTIV=1        Funktion an. Aus/fehlt: Button und Vorlage unsichtbar, alle neuen Adressen antworten 404.
 *  BEWERBEN_NUR_FUER=a,b   optional: nur diese Nutzer-IDs (Beta-Test auf der Live-Seite)
 *  BEWERBEN_LIMIT_MONAT=30 Anschreiben je Kalendermonat (Test-Anschreiben zur Vorlage zählen nicht)
 *  BEWERBEN_PLAENE=daily   Abos, die es enthalten (Frequenz aus lib/plans.ts, durch Komma getrennt)
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { ACTIVE_STATUSES, planFor } from '@/lib/plans';

export const BUCKET = 'unterlagen';

export function featureOn(): boolean {
  return process.env.BEWERBEN_AKTIV === '1';
}

export function enabledFor(userId: string | null | undefined): boolean {
  if (!featureOn() || !userId) return false;
  const only = (process.env.BEWERBEN_NUR_FUER ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return !only.length || only.includes(userId);
}

export function monthlyLimit(): number {
  const n = Number(process.env.BEWERBEN_LIMIT_MONAT);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 30;
}

export function plans(): string[] {
  return (process.env.BEWERBEN_PLAENE || 'daily').split(',').map((s) => s.trim()).filter(Boolean);
}

export function planNames(): string {
  return plans().map((f) => planFor(f)?.name ?? f).join(' oder ');
}

/** Hat der Nutzer ein Abo, das Anschreiben enthält? Freizugang (comp) zählt immer. */
export async function entitled(service: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await service.from('subscriptions').select('status, frequency, comp').eq('user_id', userId).maybeSingle();
  if (!data) return false;
  if (data.comp) return true;
  return ACTIVE_STATUSES.includes(data.status) && plans().includes(data.frequency ?? '');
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
