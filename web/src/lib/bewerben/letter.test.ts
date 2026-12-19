import { describe, expect, it } from 'vitest';
import { asciiName, plausibleRef, checkLetter, defaultAnrede, fileBase, namePattern, fitOnePage, genericSentences, letterLength, letterPrompt, structureOf, maxPagesFor, pageDecision, repairPunctuation, type Letter } from './letter';

const job = { ansprechpartner: 'Erika Muster', sprache: 'de' as const };
const L = (absaetze: string[], anrede = 'Sehr geehrte Frau Muster,'): Letter => ({ betreff: 'Bewerbung als Konstrukteur', anrede, absaetze });

describe('Antwort der KI prüfen', () => {
  it('sauberer Brief ohne Probleme', () => {
    const r = checkLetter(L(['a'.repeat(450), 'b'.repeat(450)]), { budget: 1000, job });
    expect(r.issues).toEqual([]);
    expect(r.letter?.absaetze).toHaveLength(2);
  });

  it('Grußformel am Ende wird entfernt', () => {
    const r = checkLetter(L(['a'.repeat(900), 'Mit freundlichen Grüßen', 'Max Muster']), { budget: 1000, job });
    expect(r.letter?.absaetze).toEqual(['a'.repeat(900)]);
    expect(r.issues.map((i) => i.kind)).toEqual(['gruss']);
  });

  it('Floskeln, Gedankenstriche, Doppelpunkte und Länge werden gemeldet', () => {
    const r = checkLetter(L(['Hiermit bewerbe ich mich mit großem Interesse – denn: ' + 'x'.repeat(1200)]), { budget: 1000, job });
    expect(r.issues.map((i) => i.kind).sort()).toEqual(['doppelpunkt', 'floskel', 'floskel', 'strich', 'zu_lang'].sort());
  });

  it('Bindestriche in Wörtern sind erlaubt', () => {
    const r = checkLetter(L(['CAD-Konstruktion und SAP-Kenntnisse ' + 'x'.repeat(900)]), { budget: 1000, job });
    expect(r.issues).toEqual([]);
  });

  it('ohne Ansprechpartner keine erfundene Person in der Anrede', () => {
    const r = checkLetter(L(['x'.repeat(900)], 'Sehr geehrter Herr Schmidt,'), { budget: 1000, job: { ansprechpartner: null, sprache: 'de' } });
    expect(r.letter?.anrede).toBe('Sehr geehrte Damen und Herren,');
  });

  it('kaputte Antwort', () => {
    expect(checkLetter(null, { budget: 1000, job }).letter).toBeNull();
    expect(checkLetter({ betreff: 'x', anrede: 'y', absaetze: [] }, { budget: 1000, job }).letter).toBeNull();
  });

  it('Satzzeichen-Notlösung', () => {
    expect(repairPunctuation(L(['Erstens – zweitens: drittens'])).absaetze[0]).toBe('Erstens, zweitens, drittens');
  });
});

describe('Seitencheck und Kürzungsschleife', () => {
  const long = L(['x'.repeat(1000), 'y'.repeat(1000)]);
  const shorten = async (l: Letter, target: number) => {
    const per = Math.floor(target / l.absaetze.length);
    return { ...l, absaetze: l.absaetze.map((a) => a.slice(0, per)) };
  };

  it('passt sofort: keine Kürzung', async () => {
    const r = await fitOnePage(long, async () => ({ pages: 1, result: 'pdf' }), shorten);
    expect(r).toMatchObject({ pages: 1, rounds: 0, notice: null });
  });

  it('zu lang: kürzt um etwa 10 % je Runde, bis es passt', async () => {
    const lengths: number[] = [];
    const r = await fitOnePage(long, async (l) => {
      lengths.push(letterLength(l));
      return { pages: letterLength(l) > 1700 ? 2 : 1, result: letterLength(l) };
    }, shorten);
    expect(lengths).toEqual([2000, 1800, 1620]);
    expect(r).toMatchObject({ pages: 1, rounds: 2, notice: null });
  });

  it('nach zwei Runden immer noch zu lang: ausliefern ohne Hinweis an den Nutzer', async () => {
    const r = await fitOnePage(long, async () => ({ pages: 2, result: null }), shorten);
    expect(r.rounds).toBe(2);
    expect(r.notice).toBeNull();
  });
});

describe('Kleinigkeiten', () => {
  it('Anrede aus festen Angaben', () => {
    expect(defaultAnrede({ ansprechpartner: 'Dr. Erika Muster', anrede_ansprechpartner: 'Frau', sprache: 'de' })).toBe('Sehr geehrte Frau Dr. Muster,');
    expect(defaultAnrede({ ansprechpartner: 'Kim Muster', anrede_ansprechpartner: null, sprache: 'de' })).toBe('Guten Tag Kim Muster,');
    expect(defaultAnrede({ ansprechpartner: null, anrede_ansprechpartner: null, sprache: 'de' })).toBe('Sehr geehrte Damen und Herren,');
  });

  it('Dateiname ohne Sonderzeichen', () => {
    expect(fileBase('Müller & Söhne GmbH', 'Konstrukteur (m/w/d) – Sondermaschinenbau')).toBe('Bewerbung Müller & Söhne Konstrukteur – Sondermaschinenbau');
    expect(fileBase(null, null)).toBe('Bewerbung');
    expect(fileBase('ACME Inc.', 'Engineer (all genders)', null, 'en')).toBe('Application ACME Engineer');
  });

  it('lässt nur echte Kennziffern durch', () => {
    expect(plausibleRef('KONSTRUKTIONSINGENIEUR-M-W-D_2', 'Konstruktionsingenieur')).toBeNull();
    expect(plausibleRef('REQ-4711', 'Konstruktionsingenieur')).toBe('REQ-4711');
    expect(plausibleRef('2026-123', null)).toBe('2026-123');
    expect(plausibleRef('Engineering', 'Konstrukteur')).toBeNull();
    expect(plausibleRef('https://firma.de/jobs/123', 'Konstrukteur')).toBeNull();
  });

  it('übernimmt den Aufbau des Dateinamens aus der Vorlage', () => {
    const p = namePattern('u/vorlage/1797609600056-Application-Agile-Robots-Mechanical-Engineer.docx', 'Agile Robots SE\t\t\t', 'Application as a Mechanical Engineer');
    expect(p).toEqual({ parts: [{ text: 'Application' }, { slot: 'firma' }, { slot: 'stelle' }], sep: ' ' });
    expect(fileBase('SCANLAB GmbH', 'Ingenieur für Prüfverfahren (m/w/d)', p, 'de')).toBe('Bewerbung SCANLAB Ingenieur für Prüfverfahren');
    expect(fileBase('SCANLAB GmbH', 'Test Engineer', p, 'en')).toBe('Application SCANLAB Test Engineer');
    // eigener Name bleibt, altes Datum fällt weg, Unterstriche bleiben Unterstriche
    const q = namePattern('1797609600056-Bewerbung_Emilien_Hoffmann_Siemens_Konstrukteur_2026.docx', 'Siemens AG', 'Bewerbung als Konstrukteur');
    expect(fileBase('Bosch GmbH', 'Entwicklungsingenieur Antriebe', q)).toBe('Bewerbung_Emilien_Hoffmann_Bosch_Entwicklungsingenieur_Antriebe');
    // ohne erkennbare Firma oder Stelle: kein Muster
    expect(namePattern('1797609600056-Anschreiben-final.docx', 'Siemens AG', 'Bewerbung als Konstrukteur')).toBeNull();
    expect(asciiName('Bewerbung Müller Prüfer "neu"')).toBe('Bewerbung Mueller Pruefer neu');
  });
});

describe('Englische Anzeigen und Seitenzahl', () => {
  it('Anrede ohne Ansprechpartner wird neutral auf Englisch', () => {
    const r = checkLetter({ betreff: 'Application for Engineer', anrede: 'Dear Ms Smith,', absaetze: ['x'.repeat(950)] }, { budget: 1000, job: { ansprechpartner: null, sprache: 'en' } });
    expect(r.letter?.anrede).toBe('Dear Hiring Team,');
    expect(defaultAnrede({ ansprechpartner: 'Dr. Jane Smith', anrede_ansprechpartner: 'Frau', sprache: 'en' })).toBe('Dear Dr Smith,');
  });

  it('englische Floskeln werden erkannt', () => {
    const r = checkLetter({ betreff: 'A', anrede: 'Dear Hiring Team,', absaetze: ['I am writing to apply for the role. ' + 'x'.repeat(900)] }, { budget: 1000, job: { ansprechpartner: null, sprache: 'en' } });
    expect(r.issues.some((i) => i.kind === 'floskel')).toBe(true);
  });

  it('Seiten wie Anschreiben 1, höchstens zwei', () => {
    expect(maxPagesFor(null)).toBe(1);
    expect(maxPagesFor(1)).toBe(1);
    expect(maxPagesFor(2)).toBe(2);
    expect(maxPagesFor(4)).toBe(2);
    expect(pageDecision(2, 0, 2, 2).next).toBe('fertig');
    expect(pageDecision(3, 0, 2, 2).next).toBe('kuerzen');
    expect(pageDecision(2, 0, 2, 1).next).toBe('kuerzen');
  });
});

describe('Allgemeine Sätze und eigener Stil', () => {
  it('erkennt Sätze, die nur Firma oder Stelle beschreiben', () => {
    const text = 'Ich studiere Maschinenwesen an der TUM. SCANLAB verbindet Laser-Scan-Systeme mit präziser Mechanik. Die Stelle umfasst Tests. Bei SCANLAB möchte ich Prüfverfahren entwickeln.';
    expect(genericSentences(text, 'SCANLAB GmbH')).toEqual(['SCANLAB verbindet Laser-Scan-Systeme mit präziser Mechanik.', 'Die Stelle umfasst Tests.']);
    expect(genericSentences('The role combines testing and analysis. I built test rigs.', 'Agile Robots SE')).toEqual(['The role combines testing and analysis.']);
  });

  it('Firmennamen wie "Die Bahn" machen nicht jeden Satz verdächtig', () => {
    expect(genericSentences('Die Arbeit an Stellwerken reizt mich.', 'Die Bahn AG')).toEqual([]);
  });

  it('allgemeiner Satz ist ein Mangel; eigene Wendungen der Person sind keine Floskel', () => {
    const job = { ansprechpartner: null, sprache: 'de' as const, firma: 'SCANLAB GmbH' };
    const raw = { betreff: 'Bewerbung', anrede: 'Sehr geehrte Damen und Herren,', absaetze: ['SCANLAB verbindet Mechanik und Optik. Ich freue mich auf Ihre Rückmeldung.'] };
    const kinds = checkLetter(raw, { budget: 80, job }).issues.map((i) => i.kind);
    expect(kinds).toContain('allgemein');
    expect(kinds).toContain('floskel');
    const own = checkLetter(raw, { budget: 80, job, own: 'Ich freue mich auf Ihre Rückmeldung und ein Gespräch.' }).issues.map((i) => i.kind);
    expect(own).not.toContain('floskel');
  });

  it('der Aufbau von Anschreiben 1 steht Absatz für Absatz im Auftrag', () => {
    const job = { ist_stellenanzeige: true, firma: 'X', ansprechpartner: null, anrede_ansprechpartner: null, adresse: [], stellentitel: 'Y', referenznummer: null, sprache: 'de' as const };
    const p = letterPrompt({ cv: 'cv', oldLetters: [], jobText: 'job', job, budget: 1500, paragraphs: 2, structure: ['Ich schließe mein Studium ab.', 'Ich würde mich freuen.'] });
    expect(p).toContain('Absatz 1: Ich schließe mein Studium ab.');
    expect(p).toContain('Absatz 2: Ich würde mich freuen.');
  });
});

describe('Aufbau mit Bildern', () => {
  it('vermerkt ein Bild mit Unterschrift hinter dem Absatz davor, nicht hinter der Grußformel', () => {
    const paras = [
      { role: 'anrede' as const, text: 'Dear Sir or Madam,', images: 0 },
      { role: 'brieftext' as const, text: 'I study at TUM.', images: 0 },
      { role: 'brieftext' as const, text: 'At Phantum I build wings.', images: 0 },
      { role: 'fix' as const, text: '', images: 1 },
      { role: 'fix' as const, text: 'Figure 1: Delta wing', images: 0 },
      { role: 'brieftext' as const, text: 'I look forward to it.', images: 0 },
      { role: 'fix' as const, text: 'Kind regards,', images: 1 },
    ];
    expect(structureOf(paras)).toEqual(['I study at TUM.', 'At Phantum I build wings. [Danach folgt ein Bild mit der Unterschrift "Figure 1: Delta wing". Der neue Absatz an dieser Stelle behandelt dasselbe Projekt.]', 'I look forward to it.']);
  });
});
