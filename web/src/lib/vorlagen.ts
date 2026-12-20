import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ACTIVE_STATUSES } from '@/lib/plans';

/** Word-Vorlagen unter Bewerbungsunterlagen (Klassisch erzeugt mit scripts/vorlagen.cjs, Modern und Kreativ von Hand
 *  gestaltet). Die Dateien liegen in web/vorlagen (nicht öffentlich, Download nur mit Abo), die Vorschaubilder in
 *  public/vorlagen. */
export type Vorlage = { file: string; kind: 'Lebenslauf' | 'Anschreiben'; style: string };

export const STYLES = ['Klassisch', 'Modern', 'Kreativ'];

export const VORLAGEN: Vorlage[] = STYLES.flatMap((style) => [
  { file: `Lebenslauf-${style}.docx`, kind: 'Lebenslauf' as const, style },
  { file: `Anschreiben-${style}.docx`, kind: 'Anschreiben' as const, style },
]);

export const preview = (file: string) => `/vorlagen/${file.replace(/\.docx$/, '.png')}`;

/** Abonnent: laufendes Abo oder Freizugang. */
export async function isSubscriber(service: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await service.from('subscriptions').select('status, comp').eq('user_id', userId).maybeSingle();
  return Boolean(data && (data.comp || ACTIVE_STATUSES.includes(data.status)));
}
