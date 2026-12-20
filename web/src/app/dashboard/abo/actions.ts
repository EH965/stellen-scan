'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getUser } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { ACTIVE_STATUSES, rhythmFor } from '@/lib/plans';
import { nextScanAt } from '@/lib/schedule';

/** Mails ab- oder wieder anstellen (Spalte mail_off, mit Nutzerrechten: Spaltenfreigabe in der Migration). */
export async function setMails(formData: FormData) {
  const { supabase, user } = await getUser();
  if (!user) redirect('/login');
  const off = formData.get('aus') === '1';
  const { error } = await supabase.from('search_profiles').update({ mail_off: off }).eq('user_id', user.id);
  if (error) redirect('/dashboard/abo?status=error');
  revalidatePath('/dashboard/abo');
  redirect(`/dashboard/abo?status=${off ? 'mails-aus' : 'mails-an'}`);
}

/** Mail-Rhythmus im Abo wählen: täglich, zweimal oder einmal pro Woche. Nur mit laufendem Abo (ohne Abo gilt
 *  freitags). Der nächste Prüftermin rückt auf den nächsten Tag des neuen Rhythmus. Schreibt mit der Service-Rolle,
 *  weil Nutzer subscriptions nicht ändern dürfen. */
export async function setRhythm(formData: FormData) {
  const { user } = await getUser();
  if (!user) redirect('/login');
  const rhythm = rhythmFor(String(formData.get('rhythm') ?? ''));
  if (!rhythm) redirect('/dashboard/abo?status=error');
  const service = createServiceClient();
  const { data: sub } = await service.from('subscriptions').select('status, comp').eq('user_id', user.id).maybeSingle();
  if (!sub || !(sub.comp || ACTIVE_STATUSES.includes(sub.status))) redirect('/dashboard/abo?status=error');
  const now = new Date().toISOString();
  const [a, b] = await Promise.all([
    service.from('subscriptions').update({ frequency: rhythm.key, updated_at: now }).eq('user_id', user.id),
    service.from('search_profiles').update({ frequency: rhythm.key, next_scan_at: nextScanAt(rhythm.key).toISOString() }).eq('user_id', user.id),
  ]);
  if (a.error || b.error) redirect('/dashboard/abo?status=error');
  revalidatePath('/dashboard/abo');
  redirect('/dashboard/abo?status=rhythmus');
}
