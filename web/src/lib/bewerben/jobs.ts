import 'server-only';
/**
 * Ablauf "Mit KI bewerben" als Zustandsmaschine in der Tabelle applications. Der Browser ruft für jeden Teilschritt
 * einmal /api/bewerben/[id]/weiter auf; jeder Aufruf bleibt unter 60 Sekunden (Vercel), der Stand liegt in der
 * Datenbank, ein abgebrochener Vorgang lässt sich fortsetzen.
 *
 *  Schritt 1 laden      Arbeitsagentur und Originalanzeige; danach ggf. "browser" (echter Browser)
 *  Schritt 2 pruefen    KI liest Firmendaten und prüft, ob der Text die Anzeige ist (je Kandidat ein Aufruf)
 *  Schritt 3 planen     KI sucht, was die Stelle verlangt und welche Belege aus allen Unterlagen passen
 *            entwurf    KI schreibt nach diesem Plan; bei Mängeln "ueberarbeiten" (ein zweiter Aufruf)
 *  Schritt 4 rendern    einsetzen, prüfen, PDF, Seitencheck; bei mehr als einer Seite "kuerzen" (max. 2 Runden)
 * Wartet der Ablauf auf den Nutzer, steht status = 'input' mit phase 'beschreibung' (nur wenn keine Anzeige zu finden
 * war). Fehlende Anschrift: Impressum der Firma, sonst PLZ und Ort der Anzeige; fehlender Ansprechpartner: neutrale
 * Anrede. ('firmendaten' gibt es nur noch für ältere, wartende Vorgänge.)
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchPublic } from '@/lib/safe-fetch';
import { costUsd, draftLetter, extractJob, finalLetter, planLetter, reviseLetter, shortenLetter, translateCaptions, SERIOUS, type Draft, type Usage } from './ai';
import { BUCKET, enabledFor, letterQuota, logStep, planNames, trialLeft, usedThisMonth } from './config';
import { fillTemplate } from './docx/fill';
import { pdfPages } from './extract';
import { fileBase, namePattern, maxPagesFor, pageDecision, paragraphTarget, structureOf, type JobFacts, type Letter, type LetterPlan } from './letter';
import { addressFitsPlace, addressFromImpressum, addressFromPlace, baDetailsUrl, impressumUrl, loadPosting, renderOriginal, type BaFacts, type Candidate, type TextSource } from './posting';
import { docxToPdf, pdfServiceUrl, renderPageText } from './pdf';
import { loadDocs, syncDocTexts } from './store';
import { CAPTION_PREFIX, captionLang, captionParas, type TemplatePara } from './docx/template';

export const TEST_URL = 'beispiel';

type JobState = {
  posting: { company: string | null; title: string | null; location: string | null; link_url: string | null; website?: string | null };
  ba?: BaFacts | null;
  candidates?: Candidate[];
  cand?: number;
  tried?: string[];
  originalUrl?: string | null;
  facts?: JobFacts;
  manual?: boolean;
  draft?: Draft;
  plan?: LetterPlan | null;
  captions?: Record<string, { label: string; body: string }>;
  rounds?: number;
  message?: string | null;
};

export type AppRow = {
  id: string;
  user_id: string;
  posting_url: string;
  is_test: boolean;
  status: 'running' | 'input' | 'done' | 'failed';
  step: number;
  phase: string | null;
  error: string | null;
  job: JobState | null;
  job_text: string | null;
  text_source: TextSource | null;
  letter: Letter | null;
  docx_path: string | null;
  pdf_path: string | null;
  pages: number | null;
  notice: string | null;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number | null;
  created_at: string;
  busy_until: string | null;
};

/** Was die Oberfläche sieht (ohne Stellen- und Lebenslauftexte). */
export type AppView = {
  id: string;
  status: AppRow['status'];
  /** 1 Stellenbeschreibung laden, 2 Anschreiben schreiben, 3 Dokument erstellen */
  stage: 1 | 2 | 3;
  phase: string | null;
  error: string | null;
  needs: 'beschreibung' | 'firmendaten' | null;
  message: string | null;
  facts: JobFacts | null;
  notice: string | null;
  pages: number | null;
  hasPdf: boolean;
  hasDocx: boolean;
  source: TextSource | null;
  title: string | null;
  company: string | null;
  isTest: boolean;
};

export function view(r: AppRow): AppView {
  const needs = r.status === 'input' && (r.phase === 'beschreibung' || r.phase === 'firmendaten') ? r.phase : null;
  return {
    id: r.id,
    status: r.status,
    stage: r.step <= 2 ? 1 : r.step === 3 ? 2 : 3,
    phase: r.phase,
    error: r.error,
    needs,
    message: r.job?.message ?? null,
    facts: needs === 'firmendaten' ? (r.job?.facts ?? null) : null,
    notice: r.notice,
    pages: r.pages,
    hasPdf: Boolean(r.pdf_path),
    hasDocx: Boolean(r.docx_path),
    source: r.text_source,
    title: r.job?.facts?.stellentitel ?? r.job?.posting.title ?? null,
    company: r.job?.facts?.firma ?? r.job?.posting.company ?? null,
    isTest: r.is_test,
  };
}

export class UserError extends Error {
  constructor(
    message: string,
    readonly link: string | null = null,
    readonly status = 400,
  ) {
    super(message);
  }
}

const SELECT = '*';

// ---------------------------------------------------------------- Start

/** Voraussetzungen prüfen und einen Vorgang anlegen. Läuft für dieselbe Stelle schon einer, geht es dort weiter. */
export async function startApplication(service: SupabaseClient, userId: string, postingUrl: string, test = false): Promise<AppView> {
  if (!enabledFor(userId)) throw new UserError('Nicht gefunden', null, 404);
  const quota = await letterQuota(service, userId);
  // Ohne Abo: ein Probe-Anschreiben zu einer echten Stelle, keine Test-Anschreiben
  if (!quota) {
    if (test) throw new UserError(`Test-Anschreiben sind in den Abos „${planNames()}“ enthalten.`, '/dashboard/abo');
    if (!(await trialLeft(service, userId))) {
      throw new UserError(`Dein kostenloses Probe-Anschreiben hast du schon genutzt. Weitere Anschreiben mit KI sind in den Abos „${planNames()}“ enthalten.`, '/dashboard/abo');
    }
  }
  // Doppelklick, zweiter Tab: laufenden Vorgang für dieselbe Stelle fortsetzen
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const { data: open } = await service
    .from('applications')
    .select(SELECT)
    .eq('user_id', userId)
    .eq('posting_url', test ? TEST_URL : postingUrl)
    .in('status', ['running', 'input'])
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(1);
  if (open?.[0]) return view(open[0] as AppRow);

  const { data: recent } = await service
    .from('applications')
    .select('created_at, status')
    .eq('user_id', userId)
    .gte('created_at', new Date(Date.now() - 60_000).toISOString());
  if ((recent ?? []).length >= 3) throw new UserError('Bitte warte einen Moment, bevor du das nächste Anschreiben startest.', null, 429);

  await syncDocTexts(service, userId).catch(() => undefined);
  let docs = await loadDocs(service, userId);
  if (docs.template?.template) {
    // Ältere Anschreiben 1 an heutige Regeln anpassen (Bildunterschriften, Seitenzahl)
    const { refreshTemplate } = await import('./vorlage');
    await refreshTemplate(service, docs.template);
    docs = await loadDocs(service, userId);
  }
  if (!docs.cv) throw new UserError('Lade zuerst deinen Lebenslauf hoch.', '/dashboard/unterlagen');
  if (!docs.cv.text) throw new UserError('Aus deinem Lebenslauf ließ sich kein Text lesen (eingescannt oder altes Word-Format?). Bitte lade ihn als PDF mit Text oder als .docx hoch.', '/dashboard/unterlagen');
  if (!docs.template) throw new UserError('Lade zuerst dein Anschreiben 1 als Word-Datei hoch. Es bestimmt das Layout.', '/dashboard/unterlagen#vorlage');
  if (!docs.template.confirmed_at) throw new UserError('Bei Anschreiben 1 fehlt noch etwas. Bitte prüfe die Zuordnung unter Bewerbungsunterlagen.', '/dashboard/unterlagen#vorlage');

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  if (test) {
    const { count } = await service.from('applications').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('is_test', true).gte('created_at', monthStart);
    if ((count ?? 0) >= 10) throw new UserError('Du hast diesen Monat schon viele Test-Anschreiben erzeugt. Erstelle jetzt eins zu einer echten Stelle.', '/dashboard');
    const { data: profile } = await service.from('search_profiles').select('roles').eq('user_id', userId).maybeSingle();
    const role = (profile?.roles as string[] | undefined)?.[0] ?? 'Sachbearbeiter';
    const { data, error } = await service
      .from('applications')
      .insert({ user_id: userId, posting_url: TEST_URL, is_test: true, step: 3, phase: 'entwurf', job: sampleJob(role), job_text: sampleText(role), text_source: 'beispiel' })
      .select(SELECT)
      .single();
    if (error || !data) throw new UserError('Das Test-Anschreiben ließ sich nicht starten.', null, 500);
    return view(data as AppRow);
  }

  const used = quota ? await usedThisMonth(service, userId) : 0;
  if (quota && used >= quota) {
    throw new UserError(`Du hast diesen Monat schon ${used} von ${quota} Anschreiben erstellt. Ab dem 1. geht es weiter.`, null, 429);
  }
  // Nur eigene Treffer: verhindert, dass beliebige Adressen abgerufen werden
  const { data: hit } = await service.from('user_postings').select('posting_url').eq('user_id', userId).eq('posting_url', postingUrl).maybeSingle();
  if (!hit) throw new UserError('Diese Stelle ist nicht in deiner Liste.', null, 404);
  const { data: p } = await service.from('postings').select('url, link_url, company, title, location, employer_id').eq('url', postingUrl).maybeSingle();
  if (!p) throw new UserError('Diese Stelle gibt es nicht mehr.', null, 404);
  // Webseite des Arbeitgebers: dort steht im Impressum die Anschrift, falls die Anzeige keine nennt
  const { data: emp } = p.employer_id ? await service.from('employers').select('website').eq('id', p.employer_id).maybeSingle() : { data: null };
  const job: JobState = { posting: { company: p.company, title: p.title, location: p.location, link_url: p.link_url, website: (emp?.website as string | null) ?? null } };
  const { data, error } = await service.from('applications').insert({ user_id: userId, posting_url: postingUrl, step: 1, phase: 'laden', job }).select(SELECT).single();
  if (error || !data) throw new UserError('Das Anschreiben ließ sich nicht starten.', null, 500);
  logStep(data.id, 'start', {});
  return view(data as AppRow);
}

function sampleJob(role: string): JobState {
  return {
    posting: { company: 'Beispiel GmbH', title: `${role} (m/w/d)`, location: 'Musterstadt', link_url: null },
    facts: {
      ist_stellenanzeige: true,
      firma: 'Beispiel GmbH',
      ansprechpartner: 'Erika Beispiel',
      anrede_ansprechpartner: 'Frau',
      adresse: ['Musterstraße 1', '12345 Musterstadt'],
      stellentitel: role,
      referenznummer: 'BSP-2026-01',
      sprache: 'de',
    },
  };
}

function sampleText(role: string) {
  return [
    `Beispiel GmbH sucht zum nächstmöglichen Zeitpunkt eine/n ${role} (m/w/d) in Vollzeit am Standort Musterstadt.`,
    'Die Beispiel GmbH ist ein mittelständisches Unternehmen mit 250 Beschäftigten und entwickelt Produkte für Kunden in ganz Europa.',
    'Ihre Aufgaben: Sie übernehmen die typischen fachlichen Aufgaben dieser Rolle in einem kleinen Team, arbeiten eng mit angrenzenden Abteilungen zusammen und bringen eigene Ideen zur Verbesserung von Abläufen ein.',
    'Ihr Profil: abgeschlossene Ausbildung oder Studium mit passendem Schwerpunkt, Berufserfahrung in einer vergleichbaren Position, sicherer Umgang mit den üblichen Werkzeugen des Fachs, gute Deutschkenntnisse.',
    'Wir bieten: unbefristete Anstellung, flexible Arbeitszeiten, Weiterbildung.',
    'Ihre Ansprechpartnerin: Frau Erika Beispiel, Personalabteilung, Musterstraße 1, 12345 Musterstadt. Referenznummer BSP-2026-01.',
  ].join('\n\n');
}

// ---------------------------------------------------------------- Weiter

export type Input =
  | { beschreibung: string }
  | { firmendaten: { firma?: string; ansprechpartner?: string; anrede_ansprechpartner?: string; adresse?: string[] } };

export async function getApplication(service: SupabaseClient, userId: string, id: string): Promise<AppRow | null> {
  const { data } = await service.from('applications').select(SELECT).eq('id', id).eq('user_id', userId).maybeSingle();
  return (data as AppRow) ?? null;
}

/** Einen Teilschritt ausführen. Gibt den neuen Stand zurück; läuft schon ein Schritt (zweiter Tab), den aktuellen. */
export async function advance(service: SupabaseClient, userId: string, id: string, input?: Input): Promise<AppView> {
  if (!enabledFor(userId)) throw new UserError('Nicht gefunden', null, 404);
  const nowIso = new Date().toISOString();
  const { data: locked } = await service
    .from('applications')
    .update({ busy_until: new Date(Date.now() + 75_000).toISOString() })
    .eq('id', id)
    .eq('user_id', userId)
    .in('status', ['running', 'input'])
    .or(`busy_until.is.null,busy_until.lt.${nowIso}`)
    .select(SELECT)
    .maybeSingle();
  if (!locked) {
    const row = await getApplication(service, userId, id);
    if (!row) throw new UserError('Nicht gefunden', null, 404);
    return view(row);
  }
  const row = locked as AppRow;
  const t0 = Date.now();
  const usage: Usage = { in: 0, out: 0 };
  const track = (u: Usage) => {
    usage.in += u.in;
    usage.out += u.out;
  };
  let patch: Partial<AppRow> = {};
  const label = `${row.step}/${row.phase ?? '-'}`;
  try {
    patch = await runStep(service, row, input, track);
  } catch (e) {
    const msg = e instanceof UserError ? e.message : 'Dabei ist etwas schiefgegangen. Bitte versuch es noch einmal.';
    if (!(e instanceof UserError)) console.error(`[bewerben] ${id.slice(0, 8)} Fehler in ${label}:`, e instanceof Error ? e.message : 'unbekannt');
    patch = { status: 'failed', error: msg };
  }
  const tokensIn = row.tokens_in + usage.in;
  const tokensOut = row.tokens_out + usage.out;
  const final = patch.status === 'done' || patch.status === 'failed';
  const update = {
    ...patch,
    tokens_in: tokensIn,
    tokens_out: tokensOut,
    ...(final ? { cost_usd: costUsd({ in: tokensIn, out: tokensOut }), finished_at: new Date().toISOString() } : {}),
    busy_until: null,
    updated_at: new Date().toISOString(),
  };
  const { data: saved } = await service.from('applications').update(update).eq('id', id).select(SELECT).single();
  logStep(id, label, { ms: Date.now() - t0, tokens: `${usage.in}/${usage.out}`, next: `${(saved as AppRow).step}/${(saved as AppRow).phase ?? '-'}`, status: (saved as AppRow).status, ...(final ? { tokens_gesamt: `${tokensIn}/${tokensOut}`, kosten_usd: update.cost_usd ?? 'ohne Preis' } : {}) });
  return view(saved as AppRow);
}

const MIN_MANUAL = 200;

async function runStep(service: SupabaseClient, row: AppRow, input: Input | undefined, track: (u: Usage) => void): Promise<Partial<AppRow>> {
  const job: JobState = row.job ?? { posting: { company: null, title: null, location: null, link_url: null } };

  // Eingaben des Nutzers
  if (row.status === 'input') {
    if (row.phase === 'beschreibung' && input && 'beschreibung' in input) {
      const text = input.beschreibung.trim().slice(0, 15_000);
      if (text.length < MIN_MANUAL) throw new UserError('Bitte füge die ganze Stellenbeschreibung ein (mindestens einige Sätze).');
      return { status: 'running', step: 2, phase: 'pruefen', job: { ...job, candidates: [{ source: 'manuell', text }], cand: 0, manual: true, message: null } };
    }
    if (row.phase === 'firmendaten' && input && 'firmendaten' in input) {
      const f = input.firmendaten;
      const s = (v?: string) => (v ?? '').trim().slice(0, 200) || null;
      const facts: JobFacts = {
        ...(job.facts as JobFacts),
        firma: s(f.firma) ?? job.facts?.firma ?? null,
        ansprechpartner: s(f.ansprechpartner),
        anrede_ansprechpartner: f.anrede_ansprechpartner === 'Frau' || f.anrede_ansprechpartner === 'Herr' ? f.anrede_ansprechpartner : null,
        adresse: (f.adresse ?? []).map((x) => x.trim().slice(0, 200)).filter(Boolean).slice(0, 4),
      };
      return { status: 'running', step: 3, phase: 'planen', job: { ...job, facts, message: null } };
    }
    return {}; // wartet weiter
  }

  // Schritt 1: Stellenbeschreibung laden
  if (row.step === 1 && row.phase !== 'browser') {
    const loaded = await loadPosting(
      { url: row.posting_url, link_url: job.posting.link_url, company: job.posting.company, title: job.posting.title },
      { getHtml, getBa },
    );
    const next: JobState = { ...job, ba: loaded.ba, candidates: loaded.candidates, cand: 0, tried: loaded.tried, originalUrl: loaded.originalUrl };
    const browserFirst = loaded.originalUrl && pdfServiceUrl() && !loaded.candidates.some((c) => c.source === 'arbeitsagentur');
    if (browserFirst) return { phase: 'browser', job: next };
    if (!loaded.candidates.length) return askForText(next, 'Wir konnten die Stellenbeschreibung nicht automatisch laden.');
    return { step: 2, phase: 'pruefen', job: next };
  }
  if (row.step === 1 && row.phase === 'browser') {
    const c = job.originalUrl ? await renderOriginal(job.originalUrl, { render: renderPageText }) : null;
    const candidates = c ? [c, ...(job.candidates ?? [])] : (job.candidates ?? []);
    const next = { ...job, candidates, cand: 0, tried: [...(job.tried ?? []), c ? 'browser' : 'browser-ohne-text'] };
    if (!candidates.length) return askForText(next, 'Wir konnten die Stellenbeschreibung nicht automatisch laden.');
    return { step: 2, phase: 'pruefen', job: next };
  }

  // Schritt 2: Firmendaten lesen, prüfen ob es die Anzeige ist
  if (row.step === 2) {
    const i = job.cand ?? 0;
    const c = job.candidates?.[i];
    if (!c) {
      // Die Seite ohne JavaScript war nicht die Anzeige: einmal im echten Browser versuchen
      const url = job.candidates?.find((x) => x.source === 'anzeige')?.url;
      const triedBrowser = (job.tried ?? []).some((x) => x.startsWith('browser'));
      if (url && !triedBrowser && !job.manual && pdfServiceUrl()) return { step: 1, phase: 'browser', job: { ...job, originalUrl: url, candidates: [] } };
      return askForText(job, 'Wir konnten die Stellenbeschreibung nicht sicher erkennen.');
    }
    const { job: facts, usage } = await extractJob(c.text, baHints(job.ba));
    track(usage);
    if (!facts.ist_stellenanzeige && !job.manual) {
      return { job: { ...job, cand: i + 1 } }; // nächster Kandidat im nächsten Aufruf
    }
    const merged: JobFacts = {
      ...facts,
      firma: facts.firma ?? job.ba?.firma ?? job.posting.company,
      stellentitel: facts.stellentitel ?? job.ba?.titel ?? job.posting.title?.replace(/\s*\((m|w|d|f|x)(\/(m|w|d|f|x))*\)/gi, '').trim() ?? null,
      referenznummer: facts.referenznummer ?? (c.source === 'arbeitsagentur' ? (job.ba?.refnr ?? null) : null),
    };
    // Keine Rückfrage: fehlt die Anschrift, aus dem Impressum der Firma, sonst PLZ und Ort der Anzeige
    if (!merged.adresse.length) merged.adresse = await findAddress(job.posting);
    const next: JobState = { ...job, facts: merged, candidates: undefined };
    return { job_text: c.text, text_source: c.source, step: 3, phase: 'planen', job: next };
  }

  // Schritt 3: Anschreiben schreiben
  if (row.step === 3) {
    const { cv, letters, template } = await loadDocs(service, row.user_id);
    if (!cv?.text || !template?.template) throw new UserError('Lebenslauf oder Anschreiben 1 fehlen. Bitte prüfe deine Bewerbungsunterlagen.', '/dashboard/unterlagen');
    const tpl = template.template;
    const input = {
      cv: cv.text,
      oldLetters: letters,
      structure: structureOf(tpl),
      jobText: row.job_text ?? '',
      job: job.facts as JobFacts,
      budget: template.budget_chars ?? 1500,
      paragraphs: paragraphTarget(tpl.filter((p) => p.role === 'brieftext').length),
      plan: job.plan ?? null,
    };
    // Erst planen: was zählt für diese Stelle, welche Belege aus allen Unterlagen. Klappt das nicht, ohne Plan weiter.
    if (row.phase === 'planen') {
      try {
        const { plan, usage } = await planLetter(input);
        track(usage);
        return { phase: 'entwurf', job: { ...job, plan } };
      } catch (e) {
        console.error(`[bewerben] ${row.id.slice(0, 8)} Plan:`, e instanceof Error ? e.message : 'unbekannt');
        return { phase: 'entwurf', job: { ...job, plan: null } };
      }
    }
    if (row.phase !== 'ueberarbeiten') {
      const { draft, usage } = await draftLetter(input);
      track(usage);
      const serious = !draft.letter || draft.issues.some((x) => SERIOUS.includes(x.kind));
      if (serious) return { phase: 'ueberarbeiten', job: { ...job, draft } };
      return { step: 4, phase: 'rendern', letter: finalLetter(draft, null, input.job, input.budget), job: { ...job, draft: undefined, rounds: 0 } };
    }
    const prev = job.draft as Draft;
    const { draft, usage } = await reviseLetter(input, prev);
    track(usage);
    const letter = finalLetter(prev, draft, input.job, input.budget);
    if (!letter) throw new UserError('Die KI hat kein brauchbares Anschreiben geliefert. Bitte versuch es noch einmal.');
    return { step: 4, phase: 'rendern', letter, job: { ...job, draft: undefined, rounds: 0 } };
  }

  // Schritt 4: Dokument erstellen, Seitencheck, ggf. kürzen
  if (row.step === 4) {
    const letter = row.letter as Letter;
    const facts = job.facts as JobFacts;
    if (row.phase === 'kuerzen') {
      const { template: t } = await loadDocs(service, row.user_id);
      const { letter: shorter, usage } = await shortenLetter(letter, Math.floor(letter.absaetze.reduce((n, a) => n + a.length, 0) * 0.9), facts, maxPagesFor(t?.pages));
      track(usage);
      return { phase: 'rendern', letter: shorter, job: { ...job, rounds: (job.rounds ?? 0) + 1 } };
    }
    const { template } = await loadDocs(service, row.user_id);
    if (!template?.template) throw new UserError('Dein Anschreiben 1 fehlt. Bitte lade es unter Bewerbungsunterlagen hoch.', '/dashboard/unterlagen#vorlage');
    const store = service.storage.from(BUCKET);
    const { data: blob } = await store.download(template.path);
    if (!blob) throw new UserError('Dein Anschreiben 1 ließ sich nicht laden. Bitte lade es neu hoch.', '/dashboard/unterlagen#vorlage');
    const lang = facts.sprache === 'en' ? 'en' : 'de';
    const captions = job.captions ?? (await captionTranslations(template.template as TemplatePara[], lang, track, row.id));
    const filled = await fillTemplate(new Uint8Array(await blob.arrayBuffer()), template.template as TemplatePara[], {
      ...letter,
      captions,
      firma: facts.firma,
      ansprechpartner: facts.ansprechpartner ? `${facts.anrede_ansprechpartner ? `${facts.anrede_ansprechpartner} ` : ''}${facts.ansprechpartner}` : null,
      adresse: facts.adresse,
      lang,
    });
    if (filled.problems.length) {
      console.error(`[bewerben] ${row.id.slice(0, 8)} Prüfung nach dem Einsetzen: ${filled.problems.length} Probleme`);
      throw new UserError(`Beim Einsetzen in dein Anschreiben 1 stimmte etwas nicht (${filled.problems.join(' ')}). Bitte prüfe dort die Zuordnung.`, '/dashboard/unterlagen#vorlage');
    }
    let pages: number | null = null;
    if (pdfServiceUrl()) {
      try {
        pages = await pdfPages(await docxToPdf(filled.data));
      } catch (e) {
        console.error(`[bewerben] ${row.id.slice(0, 8)} PDF-Dienst:`, e instanceof Error ? e.message : 'unbekannt');
      }
    }
    // So viele Seiten wie Anschreiben 1, höchstens zwei
    const decision = pageDecision(pages, job.rounds ?? 0, undefined, maxPagesFor(template.pages));
    if (decision.next === 'kuerzen') return { phase: 'kuerzen', pages, job: { ...job, captions } };
    const base = `${row.user_id}/bewerbungen/${row.id}`;
    const up1 = await store.upload(`${base}.docx`, filled.data, { contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', upsert: true });
    if (up1.error) throw new Error('Speichern der Word-Datei fehlgeschlagen');
    // Angeboten wird nur die Word-Datei (exakt wie Anschreiben 1). Das PDF dient nur zum Zählen der Seiten: der freie
    // Umwandler zeigt Formen und Schriften nicht immer genau wie Word.
    return { status: 'done', phase: null, pages, notice: decision.notice, docx_path: `${base}.docx`, pdf_path: null };
  }
  throw new Error(`Unbekannter Schritt ${row.step}`);
}

function askForText(job: JobState, why: string): Partial<AppRow> {
  return { status: 'input', step: 1, phase: 'beschreibung', job: { ...job, candidates: undefined, message: `${why} Bitte kopiere den Text der Anzeige hier hinein.` } };
}

/** Anschrift ohne KI: Impressum auf der Webseite der Firma, wenn es zum Arbeitsort passt; sonst "PLZ Ort" der Anzeige. */
async function findAddress(posting: JobState['posting']): Promise<string[]> {
  const fallback = addressFromPlace(posting.location);
  if (!posting.website) return fallback;
  try {
    const home = await getHtml(posting.website, 8_000);
    const url = (home && impressumUrl(home, posting.website)) || new URL('/impressum', posting.website).toString();
    const page = await getHtml(url, 8_000);
    const found = page ? addressFromImpressum(page) : [];
    return found.length && addressFitsPlace(found, posting.location) ? found : fallback;
  } catch {
    return fallback;
  }
}

function baHints(ba: BaFacts | null | undefined) {
  if (!ba) return '';
  return [
    ba.firma ? `Firma: ${ba.firma}` : '',
    ba.titel ? `Stellentitel: ${ba.titel}` : '',
    ba.arbeitgeberAdresse ? `Anschrift des Arbeitgebers: ${ba.arbeitgeberAdresse}` : '',
    ba.arbeitsort ? `Anschrift des Arbeitsorts: ${ba.arbeitsort}` : '',
    `Referenznummer der Arbeitsagentur: ${ba.refnr}`,
  ].filter(Boolean).join('\n');
}

// ---------------------------------------------------------------- Netz

async function getHtml(url: string, timeoutMs: number): Promise<string | null> {
  const { res } = await fetchPublic(url, { timeoutMs, accept: 'text/html,application/xhtml+xml' });
  if (!res.ok) return null;
  const type = res.headers.get('content-type') ?? '';
  if (type && !/html|xml|text/i.test(type)) return null;
  return (await res.text()).slice(0, 2_000_000);
}

async function getBa(refnr: string, timeoutMs: number): Promise<Record<string, unknown> | null> {
  const res = await fetch(baDetailsUrl(refnr), {
    headers: { 'X-API-Key': 'jobboerse-jobsuche', Accept: 'application/json' },
    signal: AbortSignal.timeout(Math.min(timeoutMs, 20_000)),
  });
  if (!res.ok) return null;
  return (await res.json()) as Record<string, unknown>;
}

// ---------------------------------------------------------------- Dateien

export async function fileFor(service: SupabaseClient, row: AppRow, format: 'pdf' | 'docx') {
  const path = format === 'pdf' ? row.pdf_path : row.docx_path;
  if (!path) return null;
  const { data } = await service.storage.from(BUCKET).download(path);
  if (!data) return null;
  // Aufbau des Dateinamens wie bei der hochgeladenen Vorlage (Anschreiben 1); ohne Vorlage "Bewerbung Firma Stelle"
  const { data: tpl } = await service.from('application_docs').select('path, template').eq('user_id', row.user_id).eq('kind', 'vorlage').maybeSingle();
  const roles = (tpl?.template ?? []) as { role: string; text: string }[];
  const pattern = tpl ? namePattern(tpl.path as string, roles.find((r) => r.role === 'empfaenger_firma')?.text, roles.find((r) => r.role === 'betreff')?.text) : null;
  const lang = row.job?.facts?.sprache === 'en' ? 'en' : 'de';
  const name = `${fileBase(row.job?.facts?.firma ?? row.job?.posting.company, row.job?.facts?.stellentitel ?? row.job?.posting.title, pattern, lang)}.${format}`;
  return { bytes: new Uint8Array(await data.arrayBuffer()), name };
}

/** Für das Dashboard: je Stelle das neueste fertige Anschreiben. */
export async function doneByPosting(service: SupabaseClient, userId: string): Promise<Record<string, string>> {
  const { data } = await service
    .from('applications')
    .select('id, posting_url')
    .eq('user_id', userId)
    .eq('status', 'done')
    .eq('is_test', false)
    .order('created_at', { ascending: true })
    .limit(1000);
  const out: Record<string, string> = {};
  for (const r of data ?? []) out[r.posting_url as string] = r.id as string;
  return out;
}

/** Bildunterschriften in der Sprache des Anschreibens ("Figure 2: …" in einem deutschen Brief → "Abbildung 2: …"). */
async function captionTranslations(tpl: TemplatePara[], lang: 'de' | 'en', track: (u: Usage) => void, id: string): Promise<Record<string, { label: string; body: string }>> {
  const caps = captionParas(tpl).filter((c) => captionLang(c.text) !== lang);
  if (!caps.length) return {};
  try {
    const { texts, usage } = await translateCaptions(caps.map((c) => c.text.replace(CAPTION_PREFIX, '').trim()), lang);
    track(usage);
    const out: Record<string, { label: string; body: string }> = {};
    caps.forEach((c, k) => {
      const short = /^\s*[A-Za-zÄÖÜäöü]+\./.test(c.text);
      out[c.id] = { label: lang === 'en' ? (short ? 'Fig.' : 'Figure') : short ? 'Abb.' : 'Abbildung', body: texts[k] };
    });
    return out;
  } catch (e) {
    console.error(`[bewerben] ${id.slice(0, 8)} Bildunterschriften:`, e instanceof Error ? e.message : 'unbekannt');
    return {};
  }
}
