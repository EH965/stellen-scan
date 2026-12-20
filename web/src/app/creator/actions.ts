'use server';

import { createServiceClient } from '@/lib/supabase/service';
import { notifyOperator } from '@/lib/mail';
import { clean, EMAIL_RE, ipHash } from '@/lib/form-guard';
import { LEGAL } from '@/lib/legal';
import { FOLLOWERS, NICHES, PLATFORMS } from './platforms';

export type ApplyValues = {
  name: string; email: string; platforms: string[]; profiles: string; message: string;
  followers: string; niche: string; code: string;
};
export type ApplyState = { error?: string; done?: boolean; values?: ApplyValues };

const pick = (list: readonly string[], v: string) => (list.includes(v) ? v : '');

/** Bewerbung für das Partnerprogramm speichern und den Betreiber per Mail informieren. */
export async function applyCreator(_prev: ApplyState, form: FormData): Promise<ApplyState> {
  if (clean(form.get('website'), 200)) return { error: 'Das hat nicht geklappt. Bitte lade die Seite neu.' };

  const name = clean(form.get('name'), 120);
  const email = clean(form.get('email'), 200).toLowerCase();
  const platforms = PLATFORMS.filter((p) => form.getAll('platforms').includes(p));
  const profiles = clean(form.get('profiles'), 1000);
  const message = clean(form.get('message'), 2000);
  const followers = pick(FOLLOWERS, clean(form.get('followers'), 60));
  const niche = pick(NICHES, clean(form.get('niche'), 60));
  const code = clean(form.get('code'), 20).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const values = { name, email, platforms: [...platforms], profiles, message, followers, niche, code };
  const fail = (error: string): ApplyState => ({ error, values });

  if (!platforms.length) return fail('Bitte wähle mindestens eine Plattform.');
  if (profiles.length < 3) return fail('Bitte nenne mindestens ein Profil oder schreib „noch keins“.');
  if (!followers) return fail('Bitte gib an, wie viele Follower du ungefähr hast.');
  if (!niche) return fail('Bitte wähle, worum es in deinen Videos geht.');
  if (code && (code.length < 3 || code.length > 15)) return fail('Dein Wunsch-Code braucht 3 bis 15 Buchstaben oder Ziffern.');
  if (name.length < 2) return fail('Bitte gib deinen Namen an.');
  if (!EMAIL_RE.test(email)) return fail('Bitte gib eine gültige E-Mail-Adresse an.');
  if (form.get('adult') !== 'on') return fail('Mitmachen kannst du ab 18 Jahren.');

  const service = createServiceClient();
  const ip = await ipHash();
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await service.from('creator_applications').select('id', { count: 'exact', head: true }).eq('ip_hash', ip).gte('created_at', since);
  if ((count ?? 0) >= 3) return fail('Zu viele Bewerbungen in kurzer Zeit. Bitte versuche es später noch einmal.');

  const { error } = await service.from('creator_applications').insert({
    name, email, platforms, profiles, message: message || null, ip_hash: ip, followers, niche, code_wish: code || null,
  });
  if (error) {
    console.error('Partner-Bewerbung nicht gespeichert', error.message);
    return fail(`Die Bewerbung konnte nicht gespeichert werden. Schreib uns gern an ${LEGAL.email}.`);
  }

  await notifyOperator(
    'Neue Bewerbung: Partnerprogramm',
    [
      `Name: ${name}`, `E-Mail: ${email}`, `Plattformen: ${platforms.join(', ')}`, `Profile: ${profiles}`,
      `Follower: ${followers}`, `Themen: ${niche}`, ...(code ? [`Wunsch-Code: ${code}`] : []),
      ...(message ? [`Nachricht: ${message}`] : []),
    ].join('\n'),
    email,
  );
  return { done: true };
}
