import 'server-only';
import { createServiceClient } from '@/lib/supabase/service';
import type { Doc } from '@/components/dashboard/AccountParts';
import { BUCKET, displayName, type DocKind } from './docs';

/** Hochgeladene Unterlagen eines Nutzers mit kurz gültigem Download-Link. */
export async function listDocs(userId: string, kind: DocKind): Promise<Doc[]> {
  const store = createServiceClient().storage.from(BUCKET);
  const { data } = await store.list(`${userId}/${kind}`, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } });
  const files = (data ?? []).filter((f) => f.id);
  if (!files.length) return [];
  const paths = files.map((f) => `${userId}/${kind}/${f.name}`);
  const { data: signed } = await store.createSignedUrls(paths, 600, { download: true });
  return files.map((f, i) => ({
    path: paths[i],
    name: displayName(f.name),
    ext: (f.name.split('.').pop() ?? '').toUpperCase(),
    size: Number(f.metadata?.size ?? 0),
    created: f.created_at ?? null,
    url: signed?.[i]?.signedUrl ?? null,
  }));
}
