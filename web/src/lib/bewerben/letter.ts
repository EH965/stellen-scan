/**
 * Anschreiben: Anweisungen an die KI, Prüfung der Antwort und die Kürzungsschleife. Ohne Netz und ohne Next.js,
 * damit es sich testen lässt. Die KI liefert nur JSON {betreff, anrede, absaetze}; eingesetzt wird im Code.
 */
import { isClosing, type TemplatePara } from './docx/template';

export type Letter = { betreff: string; anrede: string; absaetze: string[] };

/** Firmendaten aus der Anzeige. null = steht nicht drin (nichts erfinden). */
export type JobFacts = {
  ist_stellenanzeige: boolean;
  firma: string | null;
  ansprechpartner: string | null; // "Frau Dr. Erika Muster"
  anrede_ansprechpartner: 'Frau' | 'Herr' | null;
  adresse: string[]; // Zeilen der Postanschrift, z. B. ["Hauptstraße 1", "80331 München"]
  stellentitel: string | null;
  referenznummer: string | null;
  /** Sprache der Anzeige; in dieser Sprache wird das Anschreiben geschrieben. */
  sprache: Sprache;
};

export type Sprache = 'de' | 'en';

export const LETTER_SCHEMA = {
  type: 'object',
  properties: {
    betreff: { type: 'string' },
    anrede: { type: 'string' },
    absaetze: { type: 'array', items: { type: 'string' } },
  },
  required: ['betreff', 'anrede', 'absaetze'],
  additionalProperties: false,
};

export const JOB_SCHEMA = {
  type: 'object',
  properties: {
    ist_stellenanzeige: { type: 'boolean' },
    firma: { type: ['string', 'null'] },
    ansprechpartner: { type: ['string', 'null'] },
    anrede_ansprechpartner: { type: ['string', 'null'], enum: ['Frau', 'Herr', null] },
    adresse: { type: 'array', items: { type: 'string' } },
    stellentitel: { type: ['string', 'null'] },
    referenznummer: { type: ['string', 'null'] },
    sprache: { type: 'string', enum: ['de', 'en'] },
  },
  required: ['ist_stellenanzeige', 'firma', 'ansprechpartner', 'anrede_ansprechpartner', 'adresse', 'stellentitel', 'referenznummer', 'sprache'],
  additionalProperties: false,
};

export const JOB_SYSTEM = [
  'Du liest einen Text, der eine Stellenanzeige sein soll, und gibst Angaben für ein Anschreiben zurück.',
  'Erfinde nichts. Steht eine Angabe nicht im Text, gib null bzw. eine leere Liste zurück.',
  'ist_stellenanzeige: true nur, wenn der Text eine einzelne Stellenanzeige mit Aufgaben oder Anforderungen ist; false bei Stellenlisten, Startseiten, Fehlerseiten, Cookie-Hinweisen ohne Anzeige.',
  'firma: Name des ausschreibenden Unternehmens, wie er in der Anzeige steht (mit Rechtsform, wenn genannt).',
  'ansprechpartner: Name der genannten Kontaktperson für Bewerbungen, mit Titel, ohne Anrede (z. B. "Dr. Erika Muster"). Nur, wenn ausdrücklich genannt.',
  'anrede_ansprechpartner: "Frau" oder "Herr", wenn die Anzeige es so schreibt (z. B. "Ihre Ansprechpartnerin Frau Muster") oder der Vorname eindeutig weiblich oder männlich ist (z. B. Katja, Sabine, Anna: "Frau"; Thomas, Michael, Jan: "Herr"). Bei Vornamen, die für beide Geschlechter vorkommen oder die du nicht sicher kennst (z. B. Kim, Alex, Andrea, Toni, Sascha), und ohne Ansprechpartner: null.',
  'adresse: Postanschrift des Unternehmens als Zeilen ohne Firmennamen, z. B. ["Hauptstraße 1", "80331 München"]. Nur mit Straße und Ort. Fehlt sie im Text, darfst du die unten genannte Anschrift der Arbeitsagentur nehmen, sonst leer.',
  'stellentitel: Titel der Stelle ohne (m/w/d).',
  'referenznummer: Kennziffer der Anzeige, nur wenn sie im Text ausdrücklich als Kennziffer, Referenz- oder Job-ID genannt ist (z. B. "REQ-4711", "2026-123"). Keine Teile der Web-Adresse, keine Wiederholung des Stellentitels; sonst null.',
  'sprache: "en", wenn die Anzeige überwiegend auf Englisch geschrieben ist, sonst "de".',
].join('\n');

/** Typische Floskeln, die ein Personaler sofort überliest. */
export const FLOSKELN: RegExp[] = [
  /hiermit bewerbe ich mich/i,
  /mit (großem|grossem|großer|grosser) (interesse|freude|begeisterung)/i,
  /teamfähig/i,
  /hoch ?motiviert|motiviert und/i,
  /belastbar/i,
  /über eine einladung zu einem (persönlichen )?(vorstellungs)?gespräch (würde|freue)/i,
  /ich freue mich (sehr )?auf (ihre|eine) (rückmeldung|antwort)/i,
  /habe ich (ihre|die) (stellen)?anzeige .* gelesen/i,
  /auf (ihre|die) stellenanzeige (bin ich|aufmerksam)/i,
  /wie für mich gemacht/i,
  /ideale[rn]? kandidat/i,
  // Englisch
  /i am writing to (apply|express)/i,
  /i am (very |really )?excited to apply/i,
  /team player/i,
  /highly motivated/i,
  /i look forward to hearing from you/i,
  /perfect (fit|candidate)/i,
];

/** Gedankenstriche (– — und " - " zwischen Wörtern) im Fließtext. Bindestriche in Wörtern sind erlaubt. */
const DASH = /\s[–—-]\s|[–—]/;
const COLON = /:/;

export type LetterInput = {
  cv: string;
  oldLetters: string[];
  /** Die Brieftext-Absätze von Anschreiben 1 in ihrer Reihenfolge: Vorbild für den Aufbau. */
  structure?: string[];
  jobText: string;
  job: JobFacts;
  budget: number;
  paragraphs: number;
  /** Vorher geplant: was die Stelle verlangt und welche Belege in welchen Absatz kommen. */
  plan?: LetterPlan | null;
};

// ---------------------------------------------------------------- Plan vor dem Schreiben

export type LetterPlan = {
  anforderungen: { anforderung: string; gewicht: 'muss' | 'wichtig' | 'nebensache'; beleg: string | null; quelle: string | null }[];
  absaetze: { absatz: number; aufgabe: string; inhalte: string }[];
  weglassen: string[];
};

export const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    anforderungen: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          anforderung: { type: 'string' },
          gewicht: { type: 'string', enum: ['muss', 'wichtig', 'nebensache'] },
          beleg: { type: ['string', 'null'] },
          quelle: { type: ['string', 'null'] },
        },
        required: ['anforderung', 'gewicht', 'beleg', 'quelle'],
        additionalProperties: false,
      },
    },
    absaetze: {
      type: 'array',
      items: {
        type: 'object',
        properties: { absatz: { type: 'integer' }, aufgabe: { type: 'string' }, inhalte: { type: 'string' } },
        required: ['absatz', 'aufgabe', 'inhalte'],
        additionalProperties: false,
      },
    },
    weglassen: { type: 'array', items: { type: 'string' } },
  },
  required: ['anforderungen', 'absaetze', 'weglassen'],
  additionalProperties: false,
};

export const PLAN_SYSTEM = [
  'Du planst ein Bewerbungsanschreiben, bevor es geschrieben wird. Du schreibst noch keinen Brieftext. Antworte auf Deutsch, knapp.',
  '1. anforderungen: Die 3 bis 6 Anforderungen, die für diese Stelle am meisten zählen. Hauptaufgaben und Muss-Kriterien vor Wunsch-Kriterien. Keine allgemeinen Eigenschaften wie Teamfähigkeit, außer die Anzeige stellt sie in den Vordergrund.',
  '2. beleg: Zu jeder Anforderung der stärkste konkrete Beleg der Person (Projekt, Station, Studienfach, Werkzeug, Ergebnis), gesucht in Lebenslauf und ALLEN alten Anschreiben, nicht nur in Anschreiben 1. quelle: wo er steht ("Lebenslauf", "Anschreiben 2" …). Gibt es keinen Beleg, beleg und quelle null. Erfinde nichts und übertreibe nichts.',
  '3. absaetze: Für jeden Absatz des neuen Briefs (so viele wie verlangt) seine Aufgabe aus "Aufbau von Anschreiben 1" und die Inhalte, die er diesmal bringt. Die Aufgabe bleibt (z. B. Absatz 1 Studium und aktuelle Stelle), die Inhalte wählst du nach der Stelle: bei einer Softwarestelle etwa Programmierprojekte und Informatik-Fächer statt Konstruktion, wenn die Person beides hat. Die wichtigsten Anforderungen kommen früh. Ein Absatz, auf den ein Bild folgt ("[Danach folgt ein Bild …]"), bleibt beim Projekt des Bildes; dort verschiebst du nur den Schwerpunkt auf das, was für die Stelle zählt.',
  '4. weglassen: Inhalte aus Anschreiben 1, die für diese Stelle kaum zählen und nur Platz kosten.',
].join('\n');

/** Antwort der KI prüfen; null, wenn unbrauchbar (dann wird ohne Plan geschrieben). */
export function checkPlan(raw: unknown): LetterPlan | null {
  const d = raw as Partial<LetterPlan> | null;
  if (!d || !Array.isArray(d.anforderungen) || !Array.isArray(d.absaetze) || !d.absaetze.length) return null;
  const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 400) : null);
  return {
    anforderungen: d.anforderungen
      .map((a) => ({ anforderung: s(a?.anforderung) ?? '', gewicht: a?.gewicht === 'muss' || a?.gewicht === 'nebensache' ? a.gewicht : 'wichtig', beleg: s(a?.beleg), quelle: s(a?.quelle) }) as LetterPlan['anforderungen'][number])
      .filter((a) => a.anforderung)
      .slice(0, 8),
    absaetze: d.absaetze
      .map((a, k) => ({ absatz: Number.isInteger(a?.absatz) ? a.absatz : k + 1, aufgabe: s(a?.aufgabe) ?? '', inhalte: s(a?.inhalte) ?? '' }))
      .filter((a) => a.inhalte)
      .slice(0, 12),
    weglassen: (Array.isArray(d.weglassen) ? d.weglassen : []).map(s).filter((x): x is string => Boolean(x)).slice(0, 8),
  };
}

/** Plan als Abschnitt für den Auftrag an die KI, die den Brief schreibt. */
export function planSection(plan: LetterPlan): string {
  return [
    '## Plan für dieses Anschreiben (die Inhalte so verteilen)',
    'Was die Stelle am meisten verlangt, mit Beleg der Person:',
    ...plan.anforderungen.map((a) => `- ${a.anforderung} (${a.gewicht}); Beleg ${a.beleg ? `${a.beleg}${a.quelle ? ` [${a.quelle}]` : ''}` : 'keiner, nicht behaupten'}`),
    'Absätze:',
    ...plan.absaetze.map((a) => `- Absatz ${a.absatz} (${a.aufgabe}); Inhalt ${a.inhalte}`),
    plan.weglassen.length ? `Weglassen: ${plan.weglassen.join('; ')}` : '',
  ].filter(Boolean).join('\n');
}

/** Länge ohne Leerzeichen am Rand, so wie das Budget gezählt wird. */
export function letterLength(l: Pick<Letter, 'absaetze'>) {
  return l.absaetze.reduce((n, a) => n + a.trim().length, 0);
}

export function targetRange(budget: number) {
  return { min: Math.round(budget * 0.9), target: Math.round(budget * 0.95), max: budget };
}

/**
 * Aufbau von Anschreiben 1 für den Auftrag: die Brieftext-Absätze in Reihenfolge. Steht zwischen zwei Absätzen ein Bild,
 * wird das samt Bildunterschrift vermerkt, damit der neue Absatz davor beim selben Thema bleibt und das Bild passt.
 */
export function structureOf(paras: Pick<TemplatePara, 'role' | 'text' | 'images'>[]): string[] {
  const out: string[] = [];
  let gap: { images: number; texts: string[] } | null = null;
  for (const p of paras) {
    if (p.role === 'brieftext' && p.text.trim()) {
      if (gap?.images && out.length) {
        const caption = gap.texts.join(' ').slice(0, 200);
        out[out.length - 1] += ` [Danach folgt ein Bild${caption ? ` mit der Unterschrift "${caption}"` : ''}. Der neue Absatz an dieser Stelle behandelt dasselbe Projekt.]`;
      }
      out.push(p.text.trim());
      gap = { images: 0, texts: [] };
    } else if (gap) {
      gap.images += p.images;
      if (p.text.trim()) gap.texts.push(p.text.trim().replace(/\s+/g, ' '));
    }
  }
  return out;
}

export function paragraphTarget(templateParagraphs: number) {
  return Math.min(6, Math.max(2, templateParagraphs));
}

export const LETTER_SYSTEM = [
  'Du schreibst ein Bewerbungsanschreiben für genau diese Stelle, im Namen der Person aus dem Lebenslauf, in der Sprache, die unten unter "Sprache" steht.',
  'Regeln:',
  '1. Erfinde nichts. Nutze nur Erfahrungen, Kenntnisse, Abschlüsse, Zahlen und Erfolge, die im Lebenslauf oder in den alten Anschreiben stehen. Keine erfundenen Zahlen, Projekte, Arbeitgeber oder Zertifikate.',
  '2. Übernimm Stil, Ton, Satzlänge und typische Formulierungen der alten Anschreiben, bevorzugt der Anschreiben in derselben Sprache. Gibt es keine, schreibe sachlich, klar und persönlich. Inhalte aus den alten Anschreiben (z. B. Motivation, Interessen) darfst du nutzen, wenn sie zur Stelle passen. Schreibe so, wie die Person selbst schreibt, nicht wie ein Werbetext.',
  '3. Keine Floskeln, außer die Person nutzt sie selbst in ihren alten Anschreiben: nicht "hiermit bewerbe ich mich", nicht "mit großem Interesse", nicht "teamfähig und motiviert", nicht "belastbar", nicht "über eine Einladung würde ich mich freuen"; auf Englisch nicht "I am writing to apply", nicht "I am excited to apply", nicht "team player", nicht "highly motivated", nicht "I look forward to hearing from you" und Ähnliches.',
  '4. Baue den Brief Absatz für Absatz wie Anschreiben 1 auf (siehe "Aufbau von Anschreiben 1"): Absatz 1 erfüllt dieselbe Aufgabe wie dort Absatz 1, Absatz 2 wie dort Absatz 2 und so weiter. Beginnt die Person zum Beispiel mit Studium, Abschluss und Zeitpunkt, beginnst du genauso. Nutze dafür die Angaben aus Lebenslauf und alten Anschreiben, nicht die aus Anschreiben 1, wenn sie veraltet sind. Folgt auf einen Absatz ein Bild (vermerkt mit "[Danach folgt ein Bild …]"), muss der neue Absatz dasselbe Projekt oder dieselbe Station behandeln wie dort, denn das Bild bleibt stehen. Verbinde dieses Projekt mit der neuen Stelle.',
  '5. Übernimm die eigenen Formulierungen und Sätze der Person, wo sie passen, und passe sie an die neue Stelle an (übersetzt, wenn die Sprache wechselt). Der letzte Absatz folgt dem letzten Absatz von Anschreiben 1: Hat die Person dort einen festen Schlusssatz, schreibe ihn sinngemäß für diese Stelle und Firma.',
  '6. Keine allgemeinen Sätze über die Firma, die Branche, das Fachgebiet oder die Stelle, etwa "SCANLAB verbindet Laser-Scan-Systeme mit präziser Mechanik", "Die Stelle umfasst Tests und Analysen" oder "Die Entwicklung technischer Systeme verbindet Versuche mit Analyse". Solche Sätze sagen nichts über die Person und klingen nach KI. Jeder Satz sagt etwas über die Person (was sie gemacht hat, kann oder will) und verbindet es, wo es passt, mit einer konkreten Aufgabe oder Anforderung aus der Anzeige. Beginne nie mit einer allgemeinen Aussage.',
  '7. Keine Gedankenstriche und keine Doppelpunkte im Fließtext. Bindestriche in zusammengesetzten Wörtern sind erlaubt.',
  '8. Keine Grußformel und kein Name am Ende. Der letzte Absatz endet mit einem normalen Satz.',
  '9. anrede auf Deutsch: mit Ansprechpartner, wenn bekannt ("Sehr geehrte Frau Muster," bzw. "Sehr geehrter Herr Muster,"; ist das Geschlecht unbekannt: "Guten Tag Erika Muster,"), sonst "Sehr geehrte Damen und Herren,". Auf Englisch: "Dear Ms Muster," bzw. "Dear Mr Muster,", bei unbekanntem Geschlecht "Dear Erika Muster,", ohne Ansprechpartner "Dear Hiring Team,". Passe die Form an die alten Anschreiben an, wenn diese eine andere Anrede nutzen.',
  '10. betreff: kurz, z. B. "Bewerbung als <Stellentitel>" bzw. auf Englisch "Application for <Stellentitel>", mit Referenznummer, wenn bekannt. Ohne das Wort "Betreff".',
  '11. Halte die verlangte Länge und Absatzzahl genau ein: Die Seite ist fest gestaltet, längerer Text passt nicht.',
  '12. Gibt es unten einen "Plan für dieses Anschreiben", folge ihm: Jeder Absatz bringt die dort genannten Inhalte, die wichtigsten Anforderungen der Stelle werden mit den genannten Belegen gezeigt, was unter "Weglassen" steht, kommt nicht vor. Aufbau, Stil und Formulierungen weiter wie in den Regeln oben.',
].join('\n');

export function letterPrompt(i: LetterInput): string {
  const r = targetRange(i.budget);
  const n = paragraphTarget(i.paragraphs);
  const j = i.job;
  return [
    `Länge des Brieftexts (alle Absätze zusammen): etwa ${r.target} Zeichen, mindestens ${r.min}, höchstens ${r.max} Zeichen inklusive Leerzeichen.`,
    `Absätze: ${n}.`,
    `Sprache: ${j.sprache === 'en' ? 'Englisch (die Anzeige ist englisch; schreibe Betreff, Anrede und Brieftext auf Englisch, auch wenn Lebenslauf und alte Anschreiben deutsch sind)' : 'Deutsch'}.`,
    '',
    '## Stelle',
    `Firma: ${j.firma ?? 'unbekannt'}`,
    `Stellentitel: ${j.stellentitel ?? 'unbekannt'}`,
    `Referenznummer: ${j.referenznummer ?? 'keine'}`,
    `Ansprechpartner: ${j.ansprechpartner ? `${j.anrede_ansprechpartner ?? ''} ${j.ansprechpartner}`.trim() : 'keiner genannt'}`,
    '',
    '## Aufbau von Anschreiben 1 (Vorbild für Reihenfolge, Aufgabe jedes Absatzes und Schlusssatz)',
    i.structure?.length ? i.structure.map((t, k) => `Absatz ${k + 1}: ${t.slice(0, 1500)}`).join('\n') : 'nicht bekannt',
    '',
    ...(i.plan ? [planSection(i.plan), ''] : []),
    '## Stellenbeschreibung',
    i.jobText.slice(0, 12_000),
    '',
    '## Lebenslauf',
    i.cv.slice(0, 15_000),
    '',
    '## Alte Anschreiben der Person (Stil und eigene Formulierungen übernehmen; Inhalte aus allen Anschreiben nutzen, wenn sie zur Stelle passen)',
    i.oldLetters.length ? i.oldLetters.map((t, k) => `### Anschreiben ${k + 1}\n${t.slice(0, 6000)}`).join('\n\n') : 'keine',
  ].join('\n');
}

export type Issue = { kind: 'floskel' | 'allgemein' | 'strich' | 'doppelpunkt' | 'zu_lang' | 'zu_kurz' | 'gruss' | 'leer' | 'anrede'; text: string };

/**
 * Sätze, die nur Firma oder Stelle beschreiben ("SCANLAB verbindet …", "Die Stelle umfasst …"). Sie sagen nichts über
 * die Person. Erkannt am Satzanfang: Firmenname (erstes Wort) oder "Die Stelle/Position", "The role/position".
 */
export function genericSentences(text: string, firma: string | null | undefined): string[] {
  const word = (firma ?? '').replace(/\b(gmbh|ag|se|kg|co|mbh|inc|ltd|group|gruppe)\b\.?/gi, '').trim().split(/[\s,]+/)[0] ?? '';
  const stop = /^(die|der|das|dem|den|des|ein|eine|the|a|an)$/i.test(word);
  const esc = stop ? '' : word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const start = new RegExp(`^(${esc.length >= 3 ? `${esc}s?\\b|` : ''}(die|diese) (stelle|position|aufgabe|rolle)\\b|(the|this) (role|position|job)\\b)`, 'i');
  return (text.match(/[^.!?]+[.!?]*/g) ?? []).map((s) => s.trim()).filter((s) => start.test(s));
}

/** Antwort der KI säubern und prüfen. Grußformel und Name am Ende werden entfernt, alles andere gemeldet. */
export function checkLetter(
  raw: unknown,
  opts: { budget: number; job: Pick<JobFacts, 'ansprechpartner' | 'sprache'> & Partial<Pick<JobFacts, 'firma'>>; own?: string },
): { letter: Letter | null; issues: Issue[] } {
  const issues: Issue[] = [];
  if (!raw || typeof raw !== 'object') return { letter: null, issues: [{ kind: 'leer', text: 'Keine Antwort' }] };
  const o = raw as Record<string, unknown>;
  const betreff = typeof o.betreff === 'string' ? o.betreff.replace(/^\s*betreff\s*:?\s*/i, '').trim() : '';
  let anrede = typeof o.anrede === 'string' ? o.anrede.trim() : '';
  let absaetze = Array.isArray(o.absaetze) ? o.absaetze.filter((x): x is string => typeof x === 'string').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean) : [];
  // Grußformel (und alles danach) am Ende abschneiden
  const cut = absaetze.findIndex((a) => isClosing(a));
  if (cut >= 0) {
    absaetze = absaetze.slice(0, cut);
    issues.push({ kind: 'gruss', text: 'Grußformel entfernt' });
  }
  if (!betreff || !anrede || !absaetze.length) return { letter: null, issues: [{ kind: 'leer', text: 'Betreff, Anrede oder Text fehlt' }] };
  // Ohne bekannten Ansprechpartner keine Person in der Anrede (nichts erfinden)
  if (!opts.job.ansprechpartner && /\b(frau|herr|ms|mrs|mr|miss)\b/i.test(anrede)) {
    anrede = neutralAnrede(opts.job.sprache);
    issues.push({ kind: 'anrede', text: 'Anrede ohne Ansprechpartner auf neutral gesetzt' });
  }
  if (!/[,!]$/.test(anrede)) anrede += ',';
  const text = absaetze.join('\n');
  // Was die Person selbst in ihren Anschreiben schreibt, ist ihr Stil und keine Floskel
  for (const f of FLOSKELN) if (f.test(text) && !(opts.own && f.test(opts.own))) issues.push({ kind: 'floskel', text: `Floskel: ${text.match(f)?.[0]}` });
  for (const s of genericSentences(text, opts.job.firma)) issues.push({ kind: 'allgemein', text: `Allgemeiner Satz ohne Bezug zur Person: "${s.slice(0, 80)}"` });
  if (DASH.test(text)) issues.push({ kind: 'strich', text: 'Gedankenstrich im Text' });
  if (COLON.test(text)) issues.push({ kind: 'doppelpunkt', text: 'Doppelpunkt im Text' });
  const len = letterLength({ absaetze });
  const r = targetRange(opts.budget);
  if (len > r.max) issues.push({ kind: 'zu_lang', text: `${len} Zeichen statt höchstens ${r.max}` });
  if (len < Math.round(opts.budget * 0.75)) issues.push({ kind: 'zu_kurz', text: `${len} Zeichen statt etwa ${r.target}` });
  return { letter: { betreff, anrede, absaetze }, issues };
}

/** Rückmeldung für einen zweiten Versuch. */
export function feedback(issues: Issue[]): string {
  return `Bitte überarbeite das Anschreiben. Probleme: ${issues.map((i) => i.text).join('; ')}. Halte alle Regeln ein und antworte wieder nur mit dem JSON.`;
}

/** Letzte Notlösung für Satzzeichen, die die KI trotz Hinweis gesetzt hat. */
export function repairPunctuation(l: Letter): Letter {
  const fix = (s: string) => s.replace(/\s[–—-]\s/g, ', ').replace(/[–—]/g, '-').replace(/:\s+/g, ', ').replace(/,\s*,/g, ',');
  return { ...l, absaetze: l.absaetze.map(fix) };
}

export function shortenPrompt(l: Letter, targetChars: number, maxPages = 1) {
  return [
    `Kürze diesen Brieftext auf höchstens ${targetChars} Zeichen (alle Absätze zusammen), damit das Anschreiben auf ${maxPages === 1 ? 'eine Seite' : `${maxPages} Seiten`} passt.`,
    'Behalte Absatzzahl, Sprache, Stil und alle Regeln bei. Nichts Neues hinzufügen. Betreff und Anrede bleiben gleich.',
    '',
    JSON.stringify(l),
  ].join('\n');
}

/**
 * Seitencheck mit Kürzungsschleife: render() liefert die Seitenzahl des fertigen Dokuments, shorten() kürzt um etwa
 * 10 %. Höchstens maxRounds Kürzungen, danach wird mit Hinweis ausgeliefert.
 */
export async function fitOnePage<T>(
  letter: Letter,
  render: (l: Letter) => Promise<{ pages: number; result: T }>,
  shorten: (l: Letter, targetChars: number) => Promise<Letter>,
  maxRounds = 2,
  maxPages = 1,
): Promise<{ letter: Letter; result: T; pages: number; rounds: number; notice: string | null }> {
  let current = letter;
  let out = await render(current);
  let rounds = 0;
  while (pageDecision(out.pages, rounds, maxRounds, maxPages).next === 'kuerzen') {
    rounds++;
    current = await shorten(current, shortenTarget(current));
    out = await render(current);
  }
  return { letter: current, result: out.result, pages: out.pages, rounds, notice: pageDecision(out.pages, rounds, maxRounds, maxPages).notice };
}

export const MAX_SHORTEN_ROUNDS = 2;

/** Nach dem Erzeugen des PDF: fertig oder noch einmal kürzen? (Auch vom Ablauf auf dem Server genutzt.) */
export function pageDecision(pages: number | null, rounds: number, maxRounds = MAX_SHORTEN_ROUNDS, maxPages = 1): { next: 'fertig' | 'kuerzen'; notice: string | null } {
  if (pages !== null && pages > maxPages && rounds < maxRounds) return { next: 'kuerzen', notice: null };
  // Kein Hinweis an den Nutzer: nach den Kürzungsrunden wird ausgeliefert, wie es ist
  return { next: 'fertig', notice: null };
}

/** Höchstzahl Seiten: so viele wie Anschreiben 1 hat, aber höchstens zwei. */
export function maxPagesFor(templatePages: number | null | undefined) {
  return Math.min(2, Math.max(1, templatePages ?? 1));
}

/** Ziel einer Kürzungsrunde: etwa 10 % weniger. */
export function shortenTarget(l: Letter) {
  return Math.floor(letterLength(l) * 0.9);
}

/** Anrede aus festen Angaben, falls die KI keine liefert. */
export function neutralAnrede(sprache: Sprache | undefined) {
  return sprache === 'en' ? 'Dear Hiring Team,' : 'Sehr geehrte Damen und Herren,';
}

export function defaultAnrede(job: Pick<JobFacts, 'ansprechpartner' | 'anrede_ansprechpartner' | 'sprache'>) {
  if (!job.ansprechpartner) return neutralAnrede(job.sprache);
  const last = job.ansprechpartner.replace(/^(dr\.?|prof\.?)\s+/gi, '').trim().split(/\s+/).pop();
  const title = /\bdr\.?/i.test(job.ansprechpartner) ? 'Dr. ' : '';
  if (job.sprache === 'en') {
    if (title) return `Dear Dr ${last},`;
    if (job.anrede_ansprechpartner === 'Frau') return `Dear Ms ${last},`;
    if (job.anrede_ansprechpartner === 'Herr') return `Dear Mr ${last},`;
    return `Dear ${job.ansprechpartner},`;
  }
  if (job.anrede_ansprechpartner === 'Frau') return `Sehr geehrte Frau ${title}${last},`;
  if (job.anrede_ansprechpartner === 'Herr') return `Sehr geehrter Herr ${title}${last},`;
  return `Guten Tag ${job.ansprechpartner},`;
}

/**
 * Kennziffer nur übernehmen, wenn sie wie eine aussieht. Die KI hält manchmal ein Stück der Web-Adresse für eine
 * ("KONSTRUKTIONSINGENIEUR-M-W-D_2"): solche Werte wiederholen den Stellentitel oder "m/w/d" und landen sonst im Betreff.
 */
export function plausibleRef(ref: string | null, titel: string | null): string | null {
  if (!ref) return null;
  const r = ref.trim();
  const flat = r.toLowerCase().replace(/[äöüß]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' })[c] ?? c).replace(/[^a-z0-9]/g, '');
  if (!flat || r.length > 40 || /\s{2,}|https?:|www\.|\//i.test(r)) return null;
  if (/mwd|wmd|mfd|alle?gender/.test(flat)) return null;
  const words = (titel ?? '').toLowerCase().replace(/[äöüß]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' })[c] ?? c).split(/[^a-z0-9]+/).filter((w) => w.length >= 5);
  if (words.some((w) => flat.includes(w))) return null;
  return /\d/.test(r) ? r : null; // eine Kennziffer enthält Ziffern
}

// ---------------------------------------------------------------- Dateiname wie bei der Vorlage

const UMLAUT: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' };
const LEGAL_TAIL = /[\s,]+(gmbh|ag|se|kg|kgaa|ug|mbh|ohg|gbr|e\.?\s?v\.?|inc\.?|ltd\.?|llc|plc|s\.?a\.?|b\.?v\.?|n\.?v\.?|co\.?|&|\(haftungsbeschränkt\)|haftungsbeschränkt)\s*$/i;
/** Wörter, die zum festen Teil eines Dateinamens gehören, nicht zum Stellentitel ("Bewerbung als ..."). */
const NAME_WORDS = new Set(['application', 'bewerbung', 'anschreiben', 'cover', 'letter', 'motivationsschreiben', 'as', 'als', 'a', 'an',
  'for', 'the', 'um', 'die', 'den', 'der', 'stelle', 'position', 'initiativbewerbung']);

/** Firmenname ohne Rechtsform am Ende: "Agile Robots SE" -> "Agile Robots", "Müller & Co. KG" -> "Müller". */
export function shortCompany(s: string | null | undefined) {
  let out = (s ?? '').replace(/\s+/g, ' ').trim();
  for (let prev = ''; prev !== out; ) { prev = out; out = out.replace(LEGAL_TAIL, '').trim(); }
  return out;
}

/** Stellentitel ohne Geschlechtsangabe: "Konstrukteur (m/w/d) – Sondermaschinenbau" -> "Konstrukteur – Sondermaschinenbau". */
function shortTitle(s: string | null | undefined) {
  return (s ?? '').replace(/\(\s*(m|w|d|f|x|div|i)(\s*\/\s*(m|w|d|f|x|div|i))+\s*\)|\(\s*all genders?\s*\)|\(\s*gn\s*\)/gi, '').replace(/\s+/g, ' ').trim();
}

const norm = (w: string) => w.replace(/[äöüÄÖÜß]/g, (c) => UMLAUT[c]).toLowerCase().replace(/[^a-z0-9]/g, '');

export type NamePart = { text: string } | { slot: 'firma' | 'stelle' };
export type NamePattern = { parts: NamePart[]; sep: string };

/**
 * Aufbau des Dateinamens aus dem Namen der Vorlage ablesen. Beispiel: "Application-Agile-Robots-Mechanical-Engineer"
 * mit Firma "Agile Robots SE" und Betreff "Application as a Mechanical Engineer" ergibt "Application {firma} {stelle}".
 * Wörter der Firma -> {firma}, Wörter des Betreffs -> {stelle}, alles andere bleibt (z. B. der eigene Name), reine
 * Zahlen (alte Daten) fallen weg. Beim Hochladen wurden Leerzeichen zu "-"; "_" bleibt "_". Ohne erkennbare Firma
 * und Stelle: null.
 */
export function namePattern(stored: string, firma: string | null | undefined, betreff: string | null | undefined): NamePattern | null {
  const stem = stored.replace(/^.*\//, '').replace(/^\d{10,}-/, '').replace(/\.[a-z0-9]+$/i, '');
  const sep = (stem.match(/_/g)?.length ?? 0) > (stem.match(/-/g)?.length ?? 0) ? '_' : ' ';
  const tokens = stem.split(/[-_\s]+/).filter(Boolean);
  const firmWords = new Set(shortCompany(firma).split(/[\s&+.,/-]+/).map(norm).filter(Boolean));
  const titleWords = new Set((betreff ?? '').split(/[\s,;:/()–-]+/).map(norm).filter((w) => w && !NAME_WORDS.has(w) && !firmWords.has(w)));
  const parts: NamePart[] = [];
  let firmaSeen = false, stelleSeen = false;
  for (const tok of tokens) {
    const n = norm(tok);
    if (!n || /^\d+$/.test(n)) continue;
    const slot = firmWords.has(n) ? 'firma' : titleWords.has(n) ? 'stelle' : null;
    const last = parts[parts.length - 1];
    if (slot) {
      if (last && 'slot' in last && last.slot === slot) continue;
      if ((slot === 'firma' && firmaSeen) || (slot === 'stelle' && stelleSeen)) continue;
      parts.push({ slot });
      if (slot === 'firma') firmaSeen = true; else stelleSeen = true;
    } else {
      parts.push({ text: tok });
    }
  }
  return firmaSeen && stelleSeen ? { parts, sep } : null;
}

const TRANSLATE: Record<'de' | 'en', Record<string, string>> = {
  de: { application: 'Bewerbung', cover: 'Anschreiben', letter: '' },
  en: { bewerbung: 'Application', anschreiben: 'Cover Letter', motivationsschreiben: 'Cover Letter' },
};

/**
 * Dateiname (ohne Endung) für ein neues Anschreiben im Aufbau der Vorlage, sonst "Bewerbung Firma Stelle".
 * Feste Wörter folgen der Sprache des Anschreibens ("Application" -> "Bewerbung"). Umlaute und Leerzeichen bleiben;
 * nur Zeichen, die Windows in Dateinamen verbietet, fallen weg.
 */
export function fileBase(firma: string | null | undefined, titel: string | null | undefined, pattern?: NamePattern | null, lang: 'de' | 'en' = 'de') {
  const p = pattern ?? { parts: [{ text: lang === 'en' ? 'Application' : 'Bewerbung' }, { slot: 'firma' }, { slot: 'stelle' }], sep: ' ' };
  const value = (part: NamePart) => {
    if ('text' in part) return TRANSLATE[lang][part.text.toLowerCase()] ?? part.text;
    const v = part.slot === 'firma' ? shortCompany(firma) : shortTitle(titel);
    return p.sep === ' ' ? v : v.replace(/\s+/g, p.sep);
  };
  const name = p.parts.map(value).filter(Boolean).join(p.sep)
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150).trim();
  return name || (lang === 'en' ? 'Application' : 'Bewerbung');
}

/** Für den Download-Kopf: derselbe Name nur aus ASCII-Zeichen (ältere Programme). */
export function asciiName(name: string) {
  return name.replace(/[äöüÄÖÜß]/g, (c) => UMLAUT[c]).normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '').trim() || 'Bewerbung';
}
