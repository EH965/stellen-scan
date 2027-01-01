'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getUser } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { getStripe } from '@/lib/stripe';
import { BILLING_STATUSES } from '@/lib/plans';
import { BUCKET, DOC_KINDS, MAX_BYTES, MAX_LETTERS, type DocKind } from './docs';
import { enabledFor, featureOn } from '@/lib/bewerben/config';
import { removeFolder, syncDocTexts } from '@/lib/bewerben/store';

/** Mit KI bewerben: Text der Unterlagen auslesen bzw. Zeilen gelöschter Dateien entfernen. Darf nie den Upload stören. */
async function syncTexts(userId: string) {
  if (!featureOn()) return;
  try {
    await syncDocTexts(createServiceClient(), userId);
  } catch {
    // wird vor dem nächsten Anschreiben erneut versucht
  }
}

export type FormState = { error?: string; ok?: string };

async function requireUser() {
  const { supabase, user } = await getUser();
  if (!user) redirect('/login');
  return { supabase, user };
}

// ---------------------------------------------------------------- Unterlagen

/** Dateiname für den Speicher: nur einfache Zeichen, Umlaute umgeschrieben, Endung bleibt. */
function safeName(name: string) {
  const map: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' };
  const base = name.replace(/[äöüÄÖÜß]/g, (c) => map[c]).replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-');
  return base.replace(/^[-.]+/, '').slice(-80) || 'datei';
}

/** Prüft die ersten Bytes: PDF beginnt mit %PDF, Word (docx) ist ein ZIP, .doc ein OLE-Container, Text ist Text. */
function looksValid(bytes: Uint8Array, name: string) {
  const head = String.fromCharCode(...bytes.slice(0, 4));
  const ext = name.toLowerCase().split('.').pop();
  if (ext === 'pdf') return head === '%PDF';
  if (ext === 'docx') return head === 'PK\u0003\u0004';
  if (ext === 'doc') return bytes[0] === 0xd0 && bytes[1] === 0xcf;
  if (ext === 'txt') return !bytes.slice(0, 2048).includes(0);
  return false;
}

const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  txt: 'text/plain',
};

export async function uploadDocument(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireUser();
  const kind = String(formData.get('kind') ?? '') as DocKind;
  const file = formData.get('file');
  if (!DOC_KINDS.includes(kind)) return { error: 'Unbekannte Art von Unterlage.' };
  if (!(file instanceof File) || file.size === 0) return { error: 'Bitte wähle eine Datei aus.' };
  if (file.size > MAX_BYTES) return { error: 'Die Datei ist größer als 5 MB.' };
  const ext = file.name.toLowerCase().split('.').pop() ?? '';
  if (!MIME[ext] || (kind === 'lebenslauf' && ext === 'txt')) {
    return { error: kind === 'lebenslauf' ? 'Bitte lade den Lebenslauf als PDF oder Word-Datei hoch.' : 'Bitte lade PDF, Word oder Text hoch.' };
  }
  // Mit KI bewerben: Anschreiben 1 ist die Layout-Vorlage (eigener Upload), hier kommen Anschreiben 2 und 3 – nur Word
  const bewerben = enabledFor(user.id);
  const merged = kind === 'anschreiben' && bewerben;
  if (merged && ext !== 'docx') return { error: 'Bitte lade Anschreiben als Word-Datei (.docx) hoch.' };
  // Alte .doc-Dateien kann die KI nicht lesen
  if (bewerben && kind === 'lebenslauf' && ext === 'doc') return { error: 'Bitte lade den Lebenslauf als PDF oder Word-Datei (.docx) hoch.' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksValid(bytes, file.name)) return { error: 'Die Datei passt nicht zu ihrer Endung. Bitte prüfe sie.' };

  const store = createServiceClient().storage.from(BUCKET);
  const folder = `${user.id}/${kind}`;
  const { data: existing } = await store.list(folder, { limit: 100 });
  const maxLetters = merged ? MAX_LETTERS - 1 : MAX_LETTERS;
  if (kind === 'anschreiben' && (existing?.length ?? 0) >= maxLetters) {
    return { error: `Höchstens ${MAX_LETTERS} Anschreiben. Lösche erst ein älteres.` };
  }
  const path = `${folder}/${Date.now()}-${safeName(file.name)}`;
  const { error } = await store.upload(path, bytes, { contentType: MIME[ext], upsert: false });
  if (error) return { error: 'Das Hochladen hat nicht geklappt. Bitte noch einmal versuchen.' };
  // Es gibt nur einen Lebenslauf: der neue ersetzt den alten
  if (kind === 'lebenslauf' && existing?.length) await store.remove(existing.map((f) => `${folder}/${f.name}`));
  await syncTexts(user.id);

  revalidatePath('/dashboard/unterlagen');
  return { ok: kind === 'lebenslauf' ? 'Lebenslauf gespeichert.' : 'Anschreiben gespeichert.' };
}

export async function deleteDocument(formData: FormData) {
  const { user } = await requireUser();
  const path = String(formData.get('path') ?? '');
  // Nur eigene Dateien: der Pfad muss im Ordner des Nutzers liegen
  if (!DOC_KINDS.some((k) => path.startsWith(`${user.id}/${k}/`)) || path.includes('..')) return;
  await createServiceClient().storage.from(BUCKET).remove([path]);
  await syncTexts(user.id);
  revalidatePath('/dashboard/unterlagen');
}

// ---------------------------------------------------------------- Konto löschen

export async function deleteAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  if (String(formData.get('confirm') ?? '').trim().toUpperCase() !== 'LÖSCHEN') {
    return { error: 'Bitte tippe LÖSCHEN, um zu bestätigen.' };
  }
  const service = createServiceClient();

  // Laufendes Abo in Stripe sofort beenden, damit nichts mehr abgebucht wird
  const { data: sub, error: subError } = await service.from('subscriptions').select('stripe_customer_id, stripe_subscription_id, status').eq('user_id', user.id).maybeSingle();
  if (subError) return { error: 'Dein Abo konnte gerade nicht geprüft werden. Bitte versuch es gleich noch einmal.' };
  if (sub?.stripe_customer_id || (sub?.stripe_subscription_id && BILLING_STATUSES.includes(sub.status))) {
    try {
      const stripe = getStripe();
      if (sub.stripe_customer_id) {
        const sessions = await stripe.checkout.sessions.list({ customer: sub.stripe_customer_id, status: 'open', limit: 100 });
        for (const session of sessions.data) if (session.mode === 'subscription') await stripe.checkout.sessions.expire(session.id);
        const subscriptions = await stripe.subscriptions.list({ customer: sub.stripe_customer_id, status: 'all', limit: 100 });
        for (const current of subscriptions.data) if (BILLING_STATUSES.includes(current.status)) await stripe.subscriptions.cancel(current.id);
      } else if (sub.stripe_subscription_id) await stripe.subscriptions.cancel(sub.stripe_subscription_id);
    } catch {
      return { error: 'Dein Abo ließ sich gerade nicht beenden. Bitte versuch es gleich noch einmal oder schreib uns.' };
    }
  }

  // Unterlagen löschen
  const store = service.storage.from(BUCKET);
  for (const kind of DOC_KINDS) {
    const { data: files } = await store.list(`${user.id}/${kind}`, { limit: 100 });
    if (files?.length) await store.remove(files.map((f) => `${user.id}/${kind}/${f.name}`));
  }
  // Mit KI bewerben: Layout-Vorlage und erzeugte Anschreiben (Tabellen dazu hängen am Konto und gehen mit)
  await removeFolder(service, `${user.id}/vorlage`);
  await removeFolder(service, `${user.id}/bewerbungen`);

  // Konto löschen; Suchprofil, Firmenliste, Treffer, Scans und Abo-Eintrag hängen daran und werden mitgelöscht
  const { error } = await service.auth.admin.deleteUser(user.id);
  if (error) return { error: 'Das Konto ließ sich nicht löschen. Bitte versuch es noch einmal oder schreib uns.' };

  await supabase.auth.signOut();
  redirect('/konto-geloescht');
}
