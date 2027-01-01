import 'server-only';
import { createServiceClient } from '@/lib/supabase/service';

/** Aggregate only the authenticated user's active companies, including locked rows.
 * Call exclusively on the server with the ID from getUser(), never from request input.
 * No names, URLs or other locked company details are returned. */
export async function companyStatusCounts(userId: string) {
  const service = createServiceClient();
  const companies = () => service.from('user_employers')
    .select('employer_id', { count: 'exact', head: true })
    .eq('user_id', userId).eq('active', true);
  const [ok, missing] = await Promise.all([
    companies().eq('careers_status', 'ok'),
    companies().in('careers_status', ['missing', 'error']),
  ]);
  return { ok: ok.count, missing: missing.count };
}
