import { describe, expect, it } from 'vitest';
import { checkLetter, defaultAnrede, fileBase, fitOnePage, letterLength, repairPunctuation, type Letter } from './letter';

const job = { ansprechpartner: 'Erika Muster' };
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
    const r = checkLetter(L(['x'.repeat(900)], 'Sehr geehrter Herr Schmidt,'), { budget: 1000, job: { ansprechpartner: null } });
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

  it('nach zwei Runden immer noch zu lang: ausliefern mit Hinweis', async () => {
    const r = await fitOnePage(long, async () => ({ pages: 2, result: null }), shorten);
    expect(r.rounds).toBe(2);
    expect(r.notice).toContain('2 Seiten');
  });
});

describe('Kleinigkeiten', () => {
  it('Anrede aus festen Angaben', () => {
    expect(defaultAnrede({ ansprechpartner: 'Dr. Erika Muster', anrede_ansprechpartner: 'Frau' })).toBe('Sehr geehrte Frau Dr. Muster,');
    expect(defaultAnrede({ ansprechpartner: 'Kim Muster', anrede_ansprechpartner: null })).toBe('Guten Tag Kim Muster,');
    expect(defaultAnrede({ ansprechpartner: null, anrede_ansprechpartner: null })).toBe('Sehr geehrte Damen und Herren,');
  });

  it('Dateiname ohne Sonderzeichen', () => {
    expect(fileBase('Müller & Söhne GmbH', 'Konstrukteur (m/w/d) – Sondermaschinenbau')).toBe('Anschreiben_Mueller_Soehne_GmbH_Konstrukteur_Sondermaschinenbau');
    expect(fileBase(null, null)).toBe('Anschreiben');
  });
});
