import 'server-only';
import { createClient } from '@supabase/supabase-js';

/** Service-Client: umgeht RLS. Nur auf dem Server und nur nach eigener Prüfung des Nutzers verwenden. */
export function createServiceClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
