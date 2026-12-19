'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getUser } from '@/lib/supabase/server';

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
