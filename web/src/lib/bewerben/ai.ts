import 'server-only';
/**
 * KI-Aufrufe für "Mit KI bewerben", nur auf dem Server. OpenAI Responses API mit festem JSON-Schema, wie der Scanner
 * (scan/ai.py). OPENAI_BASE_URL kann auf die EU-Adresse eines EU-Projekts zeigen (z. B. https://eu.api.openai.com/v1).
 * Es werden nie Inhalte protokolliert, nur Tokens und Dauer.
 */
import { ROLES, type Role } from './docx/template';
import { JOB_SCHEMA, JOB_SYSTEM, LETTER_SCHEMA, LETTER_SYSTEM, checkLetter, feedback, letterPrompt, repairPunctuation, shortenPrompt, defaultAnrede, type JobFacts, type Letter, type LetterInput } from './letter';

export type Usage = { in: number; out: number };

export function model() {
  return process.env.BEWERBEN_KI_MODELL || process.env.OPENAI_MODEL || 'gpt-6-luna';
}

export function aiAvailable() {
  return Boolean(process.env.OPENAI_API_KEY);
}

/** Kosten in US-Dollar aus AI_PRICE_IN / AI_PRICE_OUT (je 1 Mio. Tokens, Preisliste des Anbieters); sonst null. */
export function costUsd(u: Usage): number | null {
  const pin = Number(process.env.AI_PRICE_IN);
  const pout = Number(process.env.AI_PRICE_OUT);
  if (!Number.isFinite(pin) || !Number.isFinite(pout) || !process.env.AI_PRICE_IN || !process.env.AI_PRICE_OUT) return null;
  return (u.in * pin + u.out * pout) / 1e6;
}

type AskResult = { data: unknown; usage: Usage };

async function ask(system: string, input: string, schema: object, name: string, effort: 'low' | 'medium' = 'low', timeoutMs = 50_000): Promise<AskResult> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('KI nicht eingerichtet (OPENAI_API_KEY fehlt)');
  const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const res = await fetch(`${base}/responses`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: model(),
      instructions: system,
      input,
      store: false,
      reasoning: { effort },
      text: { format: { type: 'json_schema', name, schema, strict: true } },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`KI-Anfrage fehlgeschlagen (HTTP ${res.status})`);
  const body = (await res.json()) as {
    status?: string;
    output?: { type: string; content?: { type: string; text?: string }[] }[];
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  const usage = { in: body.usage?.input_tokens ?? 0, out: body.usage?.output_tokens ?? 0 };
  const text = (body.output ?? [])
    .filter((o) => o.type === 'message')
    .flatMap((o) => o.content ?? [])
    .filter((c) => c.type === 'output_text')
    .map((c) => c.text ?? '')
    .join('');
  let data: unknown = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  return { data, usage };
}

const add = (a: Usage, b: Usage): Usage => ({ in: a.in + b.in, out: a.out + b.out });

// ---------------------------------------------------------------- Rollen der Vorlage

export async function assignRoles(paras: { id: string; label: string; text: string; objects: number }[]): Promise<{ roles: Record<string, Role>; usage: Usage }> {
  const list = paras.map((p) => ({ id: p.id, ort: p.label, text: p.text.slice(0, 300), objekt: p.objects > 0 }));
  const schema = {
    type: 'object',
    properties: {
      rollen: {
        type: 'array',
        items: {
          type: 'object',
          properties: { id: { type: 'string' }, rolle: { type: 'string', enum: [...ROLES] } },
          required: ['id', 'rolle'],
          additionalProperties: false,
        },
      },
    },
    required: ['rollen'],
    additionalProperties: false,
  };
  const system = [
    'Du bekommst die Absätze eines Bewerbungsanschreibens (Word-Vorlage) in Dokumentreihenfolge, mit Ort (Brief, Textfeld, Tabelle, Kopf-/Fußzeile).',
    'Ordne jedem Absatz genau eine Rolle zu:',
    'datum: die Zeile mit dem Datum (oft mit Ort, z. B. "München, 3. März 2026").',
    'empfaenger_firma: Firmenname des Empfängers (oft oben links, oft in einem Textfeld).',
    'empfaenger_ansprechpartner: Name der Kontaktperson beim Empfänger, falls eine eigene Zeile.',
    'empfaenger_adresse: Straße und PLZ/Ort des Empfängers (eine Zeile je Absatz).',
    'betreff: Betreffzeile.',
    'anrede: Anrede ("Sehr geehrte …,").',
    'brieftext: die Absätze des eigentlichen Brieftexts zwischen Anrede und Grußformel.',
    'fix: alles andere, das gleich bleibt: eigener Name und eigene Adresse/Kontakt (Absender, oft oben rechts oder in der Kopfzeile), Grußformel, Unterschrift, Name unter der Unterschrift, Anlagen, Leerzeilen, Kopf- und Fußzeilen.',
    'Im Zweifel fix. Der Absender ist nie Empfänger.',
  ].join('\n');
  const { data, usage } = await ask(system, JSON.stringify(list), schema, 'rollen');
  const roles: Record<string, Role> = {};
  const items = (data as { rollen?: { id: string; rolle: Role }[] } | null)?.rollen ?? [];
  const ids = new Set(paras.map((p) => p.id));
  for (const r of items) if (ids.has(r.id) && (ROLES as readonly string[]).includes(r.rolle)) roles[r.id] = r.rolle;
  return { roles, usage };
}

// ---------------------------------------------------------------- Firmendaten aus der Anzeige

export async function extractJob(text: string, hints: string): Promise<{ job: JobFacts; usage: Usage }> {
  const { data, usage } = await ask(JOB_SYSTEM, `${hints ? `## Angaben der Arbeitsagentur\n${hints}\n\n` : ''}## Text\n${text.slice(0, 15_000)}`, JOB_SCHEMA, 'stelle');
  const d = (data ?? {}) as Partial<JobFacts>;
  const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  return {
    job: {
      ist_stellenanzeige: d.ist_stellenanzeige === true,
      firma: s(d.firma),
      ansprechpartner: s(d.ansprechpartner),
      anrede_ansprechpartner: d.anrede_ansprechpartner === 'Frau' || d.anrede_ansprechpartner === 'Herr' ? d.anrede_ansprechpartner : null,
      adresse: Array.isArray(d.adresse) ? d.adresse.map((x) => String(x).trim()).filter(Boolean).slice(0, 4) : [],
      stellentitel: s(d.stellentitel),
      referenznummer: s(d.referenznummer),
    },
    usage,
  };
}

// ---------------------------------------------------------------- Anschreiben

export async function writeLetter(i: LetterInput): Promise<{ letter: Letter; usage: Usage; issues: string[] }> {
  const prompt = letterPrompt(i);
  let usage: Usage = { in: 0, out: 0 };
  const first = await ask(LETTER_SYSTEM, prompt, LETTER_SCHEMA, 'anschreiben', 'medium', 55_000);
  usage = add(usage, first.usage);
  let checked = checkLetter(first.data, { budget: i.budget, job: i.job });
  const serious = (c: typeof checked) => !c.letter || c.issues.some((x) => ['floskel', 'strich', 'doppelpunkt', 'zu_lang', 'zu_kurz', 'leer'].includes(x.kind));
  if (serious(checked)) {
    const retry = await ask(LETTER_SYSTEM, `${prompt}\n\n## Dein letzter Entwurf\n${JSON.stringify(checked.letter ?? first.data)}\n\n${feedback(checked.issues)}`, LETTER_SCHEMA, 'anschreiben', 'low', 55_000);
    usage = add(usage, retry.usage);
    const again = checkLetter(retry.data, { budget: i.budget, job: i.job });
    if (again.letter && (!checked.letter || again.issues.length <= checked.issues.length)) checked = again;
  }
  if (!checked.letter) throw new Error('Die KI hat kein gültiges Anschreiben geliefert.');
  let letter = checked.letter;
  if (!letter.anrede) letter.anrede = defaultAnrede(i.job);
  if (checked.issues.some((x) => x.kind === 'strich' || x.kind === 'doppelpunkt')) letter = repairPunctuation(letter);
  return { letter, usage, issues: checked.issues.map((x) => x.kind) };
}

export async function shortenLetter(l: Letter, targetChars: number, job: Pick<JobFacts, 'ansprechpartner'>): Promise<{ letter: Letter; usage: Usage }> {
  const { data, usage } = await ask(LETTER_SYSTEM, shortenPrompt(l, targetChars), LETTER_SCHEMA, 'anschreiben', 'low', 50_000);
  const checked = checkLetter(data, { budget: targetChars, job });
  if (!checked.letter) return { letter: l, usage };
  // Betreff und Anrede bleiben wie gehabt
  return { letter: repairPunctuation({ ...checked.letter, betreff: l.betreff, anrede: l.anrede }), usage };
}
