'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getUser } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { dispatchStartScan } from '@/lib/scan-trigger';
import { splitTerms } from '@/lib/format';
import { ACTIVE_STATUSES, planFor } from '@/lib/plans';
import { checkCareersPage } from '@/lib/safe-fetch';
import { searchPlaces } from '@/lib/places';
import { ENTRY_OPTIONS, EXPERIENCE_OPTIONS, INDUSTRIES } from '@/lib/types';

export type FormState = { error?: string; ok?: string };

async function requireUser() {
  const { supabase, user } = await getUser();
  if (!user) redirect('/login');
  return { supabase, user };
}

// ---------------------------------------------------------------- Suchprofil

export async function saveProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const roles = splitTerms(formData.get('roles'));
  let location = String(formData.get('location') ?? '').trim().slice(0, 120);
  let lat: number | null = Number(formData.get('location_lat')) || null;
  let lon: number | null = Number(formData.get('location_lon')) || null;
  const radius = Number(formData.get('radius_km') ?? 25);
  const levels = formData.getAll('experience_levels').map(String).filter((v) => EXPERIENCE_OPTIONS.some((o) => o.value === v));
  const known = new Set<string>(INDUSTRIES);
  const industries = [
    ...formData.getAll('industries').map(String).filter((v) => known.has(v)),
    ...splitTerms(formData.get('industries_extra')).map((v) => v.slice(0, 60)),
  ].filter((v, i, all) => all.indexOf(v) === i).slice(0, 12);
  const wishCompanies = splitTerms(formData.get('wish_companies')).map((v) => v.slice(0, 100));
  const exclude = splitTerms(formData.get('exclude_terms'));
  const entryKinds = formData.getAll('entry_kinds').map(String).filter((v) => ENTRY_OPTIONS.some((o) => o.value === v));
  const rescan = formData.get('rescan') === 'on';
  const next = String(formData.get('next') ?? '/dashboard');

  if (!roles.length) return { error: 'Bitte mindestens eine Rolle angeben, z. B. „Konstrukteur“.' };
  if (!levels.length && !entryKinds.length) return { error: 'Bitte auswählen, wie viel Berufserfahrung die Stellen verlangen sollen (oder Stellen für Studierende).' };
  if (location.length < 2) return { error: 'Bitte einen Ort oder eine Postleitzahl angeben.' };
  if (!Number.isFinite(radius) || radius < 5 || radius > 200) return { error: 'Der Umkreis muss zwischen 5 und 200 km liegen.' };
  if (lat == null || lon == null || Math.abs(lat - 51.2) > 4.5 || Math.abs(lon - 10.4) > 5) {
    // ohne Auswahl aus der Liste: Eingabe prüfen und den ersten Treffer nehmen ("münchen" → München)
    const found = await searchPlaces(location);
    if (found && !found.length) return { error: `„${location}“ haben wir in Deutschland nicht gefunden. Bitte einen Ort aus der Vorschlagsliste wählen oder die Postleitzahl eingeben.` };
    if (found) ({ value: location, lat, lon } = found[0]);
    else lat = lon = null;  // Ortsdienst nicht erreichbar: Eingabe so übernehmen, der Scan sucht den Ort selbst
  }
  // weitere Suchorte, gleich geprüft wie der Hauptort; doppelte fallen weg
  const extraLocations: { name: string; lat: number | null; lon: number | null }[] = [];
  for (const key of ['location_2', 'location_3']) {
    let name = String(formData.get(key) ?? '').trim().slice(0, 120);
    if (name.length < 2) continue;
    let xlat: number | null = Number(formData.get(`${key}_lat`)) || null;
    let xlon: number | null = Number(formData.get(`${key}_lon`)) || null;
    if (xlat == null || xlon == null || Math.abs(xlat - 51.2) > 4.5 || Math.abs(xlon - 10.4) > 5) {
      const found = await searchPlaces(name);
      if (found && !found.length) return { error: `„${name}“ haben wir in Deutschland nicht gefunden. Bitte einen Ort aus der Vorschlagsliste wählen oder die Postleitzahl eingeben.` };
      if (found) ({ value: name, lat: xlat, lon: xlon } = found[0]);
      else xlat = xlon = null;
    }
    const same = (n: string) => n.toLowerCase() === name.toLowerCase();
    if (same(location) || extraLocations.some((x) => same(x.name))) continue;
    extraLocations.push({ name, lat: xlat, lon: xlon });
  }

  const values = {
    roles,
    location,
    lat,
    lon,
    extra_locations: extraLocations,
    radius_km: Math.round(radius),
    experience_levels: levels,
    industries,
    wish_companies: wishCompanies,
    exclude_terms: exclude,
    entry_kinds: entryKinds,
    include_agencies: formData.get('include_agencies') === 'on',
    updated_at: new Date().toISOString(),
  };

  const { data: existing } = await supabase.from('search_profiles').select('user_id, roles').eq('user_id', user.id).maybeSingle();
  const { error } = existing
    ? await supabase.from('search_profiles').update(values).eq('user_id', user.id)
    : await supabase.from('search_profiles').insert({ user_id: user.id, ...values });
  if (error) {
    console.error('saveProfile', error.code, error.message);
    return { error: 'Speichern hat nicht geklappt. Bitte noch einmal versuchen.' };
  }
  if (existing && existing.roles.join('|') !== roles.join('|')) {
    // Rollen geändert: ähnliche Jobtitel und Berufsfelder beim nächsten Scan neu ableiten
    await createServiceClient().from('search_profiles').update({ role_variants: [], search_terms: [], employer_types: [], fields: [] }).eq('user_id', user.id);
  }
  if (existing) {
    // Profil geändert: die KI beurteilt beim nächsten Lauf alle Stellen neu, ob sie passen
    await createServiceClient().from('posting_verdicts').delete().eq('user_id', user.id);
  }

  if (rescan) {
    const result = await queueStartScan(user.id);
    if (result.error) return result;
  }

  revalidatePath('/dashboard', 'layout');
  redirect(next.startsWith('/') ? next : '/dashboard');
}

/** Knopf „Stellenscan starten“ im Dashboard. */
export async function startScan(_prev: FormState, _formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const { data: profile } = await supabase.from('search_profiles').select('user_id').eq('user_id', user.id).maybeSingle();
  if (!profile) redirect('/onboarding');
  const result = await queueStartScan(user.id);
  if (result.error) return result;
  revalidatePath('/dashboard', 'layout');
  return { ok: 'Der Stellenscan startet.' };
}

async function queueStartScan(userId: string): Promise<FormState> {
  const service = createServiceClient();
  const { data: open } = await service.from('scans').select('id').eq('user_id', userId).in('status', ['queued', 'running']).limit(1);
  if (open?.length) return {};
  const since = new Date(Date.now() - 6 * 3600_000).toISOString();
  const { count } = await service.from('scans').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('kind', 'start').gte('created_at', since);
  if ((count ?? 0) >= 3) return { error: 'Du hast in den letzten Stunden schon mehrere Scans gestartet. Bitte später noch einmal.' };
  const { data, error } = await service.from('scans').insert({ user_id: userId, kind: 'start', status: 'queued' }).select('id').single();
  if (error || !data) return { error: 'Der Scan konnte nicht gestartet werden.' };
  await dispatchStartScan(data.id);
  return {};
}

// ---------------------------------------------------------------- Treffer

export async function setPostingStatus(formData: FormData) {
  const { supabase, user } = await requireUser();
  const url = String(formData.get('url') ?? '');
  const status = String(formData.get('status') ?? '');
  if (!['neu', 'gesehen', 'gemerkt', 'ausgeblendet'].includes(status)) return;
  await supabase.from('user_postings').update({ status }).eq('user_id', user.id).eq('posting_url', url);
  revalidatePath('/dashboard');
}

// ---------------------------------------------------------------- Firmen

export async function toggleEmployer(formData: FormData) {
  const { supabase, user } = await requireUser();
  const id = String(formData.get('employer_id') ?? '');
  const active = formData.get('active') === 'true';
  await supabase.from('user_employers').update({ active }).eq('user_id', user.id).eq('employer_id', id);
  revalidatePath('/dashboard/firmen');
}

function normName(name: string) {
  return name
    .toLowerCase()
    .replace(/\b(gmbh|ag|se|kg|kgaa|mbh|co|ug|ohg|e\.?v\.?|inc|ltd|haftungsbeschränkt)\b\.?/g, ' ')
    .replace(/[^a-z0-9äöüß]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function addEmployer(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const name = String(formData.get('name') ?? '').trim();
  const url = parseUrl(formData.get('careers_url'));
  if (name.length < 2) return { error: 'Bitte den Namen der Firma angeben.' };
  if (!url) return { error: 'Bitte die vollständige Adresse der Karriereseite angeben (beginnt mit https://).' };

  const [{ data: sub }, { count }] = await Promise.all([
    supabase.from('subscriptions').select('status, frequency').eq('user_id', user.id).maybeSingle(),
    supabase.from('user_employers').select('employer_id', { count: 'exact', head: true }).eq('user_id', user.id).eq('active', true),
  ]);
  const plan = sub && ACTIVE_STATUSES.includes(sub.status) ? planFor(sub.frequency) : undefined;
  if (plan?.employerLimit && (count ?? 0) >= plan.employerLimit) {
    return { error: `Dein Plan umfasst bis zu ${plan.employerLimit} aktive Firmen. Entferne eine andere Firma oder wechsle den Plan.` };
  }

  const check = await checkCareersPage(url);
  const service = createServiceClient();
  const norm = normName(name);
  const { data: found } = await service.from('employers').select('id').eq('name_norm', norm).maybeSingle();
  let employerId = found?.id as string | undefined;
  if (!employerId) {
    const { data, error } = await service.from('employers').insert({ name, name_norm: norm, source: 'user' }).select('id').single();
    if (error || !data) return { error: 'Die Firma konnte nicht gespeichert werden.' };
    employerId = data.id;
  }
  await service.from('user_employers').upsert(
    {
      user_id: user.id, employer_id: employerId, origin: 'manual', active: true, found_via: 'manual',
      careers_url: check.url, careers_status: check.ok ? 'ok' : 'error', careers_note: check.note, updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,employer_id' },
  );
  revalidatePath('/dashboard', 'layout');
  return check.ok ? { ok: `${name} ist dabei. Die Karriereseite ist erreichbar.` } : { error: `${name} ist gespeichert, aber die Karriereseite ist nicht erreichbar: ${check.note}` };
}

function parseUrl(value: FormDataEntryValue | null) {
  let raw = String(value ?? '').trim();
  if (raw && !/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
  try {
    const u = new URL(raw);
    return ['https:', 'http:'].includes(u.protocol) && u.hostname.includes('.') ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Karriereseite für eine Firma aus der Liste selbst eintragen (z. B. wenn der Scan keine gefunden hat). */
export async function setCareersUrl(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const employerId = String(formData.get('employer_id') ?? '');
  const url = parseUrl(formData.get('careers_url'));
  if (!url) return { error: 'Bitte eine gültige Adresse angeben, z. B. https://firma.de/karriere.' };
  const { data: link } = await supabase.from('user_employers').select('employer_id').eq('user_id', user.id).eq('employer_id', employerId).maybeSingle();
  if (!link) return { error: 'Diese Firma ist nicht in deiner Liste.' };

  const check = await checkCareersPage(url);
  const service = createServiceClient();
  await service
    .from('user_employers')
    .update({ careers_url: check.url, careers_status: check.ok ? 'ok' : 'error', careers_note: check.note ?? 'Selbst eingetragen', updated_at: new Date().toISOString() })
    .eq('user_id', user.id)
    .eq('employer_id', employerId);
  revalidatePath('/dashboard', 'layout');
  return check.ok ? { ok: 'Gespeichert.' } : { error: check.note ?? 'Seite nicht erreichbar.' };
}
