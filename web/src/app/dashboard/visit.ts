'use server';

import { getUser } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { VISIT_GAP_MS } from '@/lib/visit';

/** Besuch der Stellen-Seite festhalten: nach mehr als einer Stunde Pause beginnt ein neuer Besuch, dann wird der
 *  bisherige Besuch zum Stichtag für "Neu". Schreibt mit der Service-Rolle, nur für die eigene Zeile. */
export async function markVisit() {
  const { user } = await getUser();
  if (!user) return;
  const service = createServiceClient();
  const { data } = await service.from('search_profiles').select('last_visit_at').eq('user_id', user.id).maybeSingle<{ last_visit_at: string | null }>();
  if (!data) return;
  const now = new Date();
  const last = data.last_visit_at;
  const newVisit = !last || now.getTime() - Date.parse(last) > VISIT_GAP_MS;
  await service
    .from('search_profiles')
    .update(newVisit ? { prev_visit_at: last, last_visit_at: now.toISOString() } : { last_visit_at: now.toISOString() })
    .eq('user_id', user.id);
}
