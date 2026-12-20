import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { dateLikeTemplate } from './date';
import { docxParagraphTexts, englishClosing, fillTemplate, germanClosing, type LetterValues } from './fill';
import { checkFonts, usedFonts } from './fonts';
import { Docx } from './ooxml';
import { budgetChars, checkTemplate, closingText, fixedRoles, toTemplateParas, type Role, type TemplatePara } from './template';
import { classicLetter, makeDocx, p, pImage, pRuns, table, textbox } from './testdocs';

const TODAY = { y: 2026, m: 12, d: 17 };

/** Rollen nach Text zuordnen (in den Tests statt der KI). */
async function roles(data: Uint8Array, map: Record<string, Role>): Promise<TemplatePara[]> {
  const d = await Docx.load(data);
  const paras = d.paragraphs();
  const r: Record<string, Role> = { ...fixedRoles(paras) };
  for (const x of paras) {
    const hit = Object.entries(map).find(([t]) => x.text === t);
    if (hit) r[x.id] = hit[1];
  }
  return toTemplateParas(paras, r);
}

const CLASSIC_ROLES: Record<string, Role> = {
  'München, 3. März 2026': 'datum',
  'Beispiel GmbH': 'empfaenger_firma',
  'Frau Erika Beispiel': 'empfaenger_ansprechpartner',
  'Industriestraße 7': 'empfaenger_adresse',
  '70565 Stuttgart': 'empfaenger_adresse',
  'Bewerbung als Konstrukteur': 'betreff',
  'Sehr geehrte Frau Beispiel,': 'anrede',
  'Erster Absatz mit mehreren Läufen und Formatierung.': 'brieftext',
  'Zweiter Absatz zum bisherigen Brief.': 'brieftext',
  'Dritter Absatz zum Abschluss.': 'brieftext',
};

const LETTER: LetterValues = {
  betreff: 'Bewerbung als Entwicklungsingenieur, Referenz 4711',
  anrede: 'Sehr geehrter Herr Neumann,',
  absaetze: ['Neuer erster Absatz.', 'Neuer zweiter Absatz.', 'Neuer dritter Absatz.'],
  firma: 'Neue Firma AG',
  ansprechpartner: 'Herr Jan Neumann',
  adresse: ['Ringstraße 1', '10115 Berlin'],
  today: TODAY,
};

const texts = async (data: Uint8Array) => (await docxParagraphTexts(data)).map((x) => x.text);
const fixTexts = (t: TemplatePara[]) => t.filter((x) => x.role === 'fix' && x.text.trim()).map((x) => x.text);
const isSubsequence = (needle: string[], hay: string[]) => {
  let i = 0;
  for (const h of hay) if (h === needle[i]) i++;
  return i === needle.length;
};

describe('Vorlage lesen', () => {
  it('findet Absätze in Textfeldern, Kopf- und Fußzeile, mit stabilen IDs und ohne doppelte Fallback-Kopien', async () => {
    const d = await Docx.load(await classicLetter());
    const paras = d.paragraphs();
    const box = paras.filter((x) => x.where === 'textfeld');
    expect(box.map((x) => x.text)).toEqual([
      'Max Muster', 'Bahnhofstraße 5', '80335 München', '', 'München, 3. März 2026',
      'Beispiel GmbH', 'Frau Erika Beispiel', 'Industriestraße 7', '70565 Stuttgart',
    ]);
    expect(box[0].label).toBe('Textfeld 1');
    expect(box[5].label).toBe('Textfeld 2');
    expect(paras.find((x) => x.where === 'kopfzeile')?.id).toBe('header1:0');
    expect(paras.find((x) => x.where === 'fusszeile')?.text).toContain('Telefon');
    // Anker-Absatz des Textfelds hat keinen eigenen Text, aber ein Objekt
    expect(paras[0].text).toBe('');
    expect(paras[0].objects).toBe(1);
    // Text über mehrere Läufe
    expect(paras.some((x) => x.text === 'Erster Absatz mit mehreren Läufen und Formatierung.')).toBe(true);
    // gleiche Datei, gleiche IDs
    const again = (await Docx.load(await classicLetter())).paragraphs().map((x) => x.id);
    expect(again).toEqual(paras.map((x) => x.id));
  });

  it('liest Absätze in Tabellen', async () => {
    const d = await Docx.load(await makeDocx([table([[p('Links'), p('Rechts')]]), p('Text')]));
    expect(d.paragraphs().map((x) => [x.where, x.text])).toEqual([['tabelle', 'Links'], ['tabelle', 'Rechts'], ['brief', 'Text']]);
  });
});

describe('Einsetzen', () => {
  it('klassisches Anschreiben: alles an seinem Platz, feste Absätze identisch, Grußformel einmal, Bild da', async () => {
    const src = await classicLetter();
    const tpl = await roles(src, CLASSIC_ROLES);
    const { data, problems } = await fillTemplate(src, tpl, LETTER);
    expect(problems).toEqual([]);
    const out = await texts(data);
    expect(out).toContain('München, 17. Dezember 2026');
    expect(out).toContain('Neue Firma AG');
    expect(out).toContain('Herr Jan Neumann');
    expect(out).toContain('Ringstraße 1');
    expect(out).toContain('10115 Berlin');
    expect(out).toContain(LETTER.betreff);
    expect(out).toContain('Sehr geehrter Herr Neumann,');
    expect(out.filter((t) => t === 'Mit freundlichen Grüßen')).toHaveLength(1);
    expect(isSubsequence(fixTexts(tpl), out)).toBe(true);
    expect((await Docx.load(data)).imageCount()).toBe(1);
    // Alter Text ist weg
    expect(out.join('\n')).not.toContain('Zweiter Absatz zum bisherigen');
  });

  it('ändert auch die Kopie im Textfeld-Fallback (altes Word)', async () => {
    const src = await classicLetter();
    const { data } = await fillTemplate(src, await roles(src, CLASSIC_ROLES), LETTER);
    const xml = await (await JSZip.loadAsync(data)).file('word/document.xml')!.async('string');
    expect(xml.split('Neue Firma AG').length - 1).toBe(2);
    expect(xml).not.toContain('Beispiel GmbH');
    expect(xml.split('München, 17. Dezember 2026').length - 1).toBe(2);
  });

  it('Text über mehrere Läufe: landet im ersten Lauf mit dessen Format, die übrigen sind leer', async () => {
    const src = await classicLetter();
    const { data } = await fillTemplate(src, await roles(src, CLASSIC_ROLES), LETTER);
    const d = await Docx.load(data);
    const para = d.paragraphs().find((x) => x.text === 'Neuer erster Absatz.')!;
    const runs = para.el.getElementsByTagNameNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main', 't');
    expect(runs.length).toBe(1);
    expect(para.el.toString()).toContain('<w:sz w:val="22"/>');
    expect(para.el.toString()).toContain('<w:spacing w:after="120"/>');
  });

  it('mehr KI-Absätze: letzter Brieftext-Absatz wird mit Format und Leerzeile geklont', async () => {
    const src = await classicLetter();
    const tpl = await roles(src, CLASSIC_ROLES);
    const five = { ...LETTER, absaetze: ['A1.', 'A2.', 'A3.', 'A4.', 'A5.'] };
    const { data, problems } = await fillTemplate(src, tpl, five);
    expect(problems).toEqual([]);
    const out = await texts(data);
    const i = out.indexOf('A3.');
    expect(out.slice(i, i + 5)).toEqual(['A3.', '', 'A4.', '', 'A5.']);
    expect(out[i + 6]).toBe('Mit freundlichen Grüßen');
  });

  it('weniger KI-Absätze: überzählige Brieftext-Absätze samt Leerzeile entfernt', async () => {
    const src = await classicLetter();
    const tpl = await roles(src, CLASSIC_ROLES);
    const { data, problems } = await fillTemplate(src, tpl, { ...LETTER, absaetze: ['Nur einer.'] });
    expect(problems).toEqual([]);
    const out = await texts(data);
    const i = out.indexOf('Nur einer.');
    expect(out.slice(i, i + 3)).toEqual(['Nur einer.', '', 'Mit freundlichen Grüßen']);
  });

  it('ohne Ansprechpartner: Zeile entfällt, nichts wird erfunden', async () => {
    const src = await classicLetter();
    const { data, problems } = await fillTemplate(src, await roles(src, CLASSIC_ROLES), { ...LETTER, ansprechpartner: null, anrede: 'Sehr geehrte Damen und Herren,' });
    expect(problems).toEqual([]);
    const out = await texts(data);
    expect(out.join('\n')).not.toContain('Erika');
    const box = out.slice(out.indexOf('Neue Firma AG'), out.indexOf('Neue Firma AG') + 3);
    expect(box).toEqual(['Neue Firma AG', 'Ringstraße 1', '10115 Berlin']);
  });

  it('mehr Adresszeilen als Absätze: Rest mit Zeilenumbruch im letzten Absatz', async () => {
    const src = await classicLetter();
    const { data } = await fillTemplate(src, await roles(src, CLASSIC_ROLES), { ...LETTER, adresse: ['Gebäude 3', 'Ringstraße 1', '10115 Berlin'] });
    expect(await texts(data)).toContain('Ringstraße 1\n10115 Berlin');
  });

  it('Unterschrift-Bild unter der Grußformel bleibt, auch wenn der Brief kürzer wird', async () => {
    const src = await classicLetter();
    const { data } = await fillTemplate(src, await roles(src, CLASSIC_ROLES), { ...LETTER, absaetze: ['Kurz.'] });
    const d = await Docx.load(data);
    const paras = d.paragraphs();
    const closing = paras.findIndex((x) => x.text === 'Mit freundlichen Grüßen');
    expect(paras[closing + 1].images).toBe(1);
    expect(paras[closing + 2].text).toBe('Max Muster');
  });

  it('Layout nur mit Leerzeilen und Leerzeichen, Datum mit Ort im Text', async () => {
    const src = await makeDocx([
      p('Anna Beispiel'), p('Weg 1, 12345 Ort'), p(''), p(''), p('Firma X'), p('Straße 2'), p('54321 Stadt'), p(''), p(''),
      p('                                                            Ort, den 01.02.2025'), p(''), p('Bewerbung'), p(''),
      p('Hallo zusammen,'), p(''), p('Text eins.'), p(''), p('Text zwei.'), p(''), p('Beste Grüße'), p(''), p('Anna Beispiel'),
    ]);
    const tpl = await roles(src, {
      'Firma X': 'empfaenger_firma', 'Straße 2': 'empfaenger_adresse', '54321 Stadt': 'empfaenger_adresse',
      '                                                            Ort, den 01.02.2025': 'datum', Bewerbung: 'betreff',
      'Hallo zusammen,': 'anrede', 'Text eins.': 'brieftext', 'Text zwei.': 'brieftext',
    });
    const { data, problems } = await fillTemplate(src, tpl, { ...LETTER, absaetze: ['B1.', 'B2.', 'B3.'] });
    expect(problems).toEqual([]);
    const out = await texts(data);
    expect(out).toContain('                                                            Ort, den 17.12.2026');
    expect(out.slice(out.indexOf('B1.'), out.indexOf('B1.') + 7)).toEqual(['B1.', '', 'B2.', '', 'B3.', '', 'Beste Grüße']);
    expect(out.filter((t) => t === 'Beste Grüße')).toHaveLength(1);
  });

  it('Kopf- und Fußzeile bleiben unverändert', async () => {
    const src = await classicLetter();
    const { data } = await fillTemplate(src, await roles(src, CLASSIC_ROLES), LETTER);
    const all = await docxParagraphTexts(data);
    expect(all.filter((x) => x.where === 'kopfzeile').map((x) => x.text)).toEqual(['Max Muster · Bewerbung']);
    expect(all.filter((x) => x.where === 'fusszeile').map((x) => x.text)).toEqual(['Telefon 0170 000000 · max@example.org']);
  });

  it('Datum im Textfeld als Feld (DATE) wird durch festen Text ersetzt', async () => {
    const dateField = '<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> DATE \\@ "dd.MM.yyyy" </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>01.01.2020</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>';
    const src = await makeDocx([textbox([dateField]), p('Brief.'), p('Mit freundlichen Grüßen')]);
    const tpl = await roles(src, { '01.01.2020': 'datum', 'Brief.': 'brieftext' });
    const { data, problems } = await fillTemplate(src, tpl, { ...LETTER, absaetze: ['Neu.'] });
    expect(problems).toEqual([]);
    const xml = await (await JSZip.loadAsync(data)).file('word/document.xml')!.async('string');
    expect(xml).not.toContain('instrText');
    expect(await texts(data)).toContain('17.12.2026');
  });

  it('meldet, wenn die KI eine Grußformel in den Text schreibt', async () => {
    const src = await classicLetter();
    const { problems } = await fillTemplate(src, await roles(src, CLASSIC_ROLES), { ...LETTER, absaetze: ['Text.', 'Mit freundlichen Grüßen'] });
    expect(problems.join(' ')).toContain('Grußformel 2-mal');
  });

  it('lehnt eine Zuordnung ab, die nicht zur Datei passt', async () => {
    const src = await classicLetter();
    const tpl = await roles(src, CLASSIC_ROLES);
    const other = await makeDocx([p('Ganz anderer Brief')]);
    const { problems } = await fillTemplate(other, tpl, LETTER);
    expect(problems[0]).toContain('passt nicht');
  });

  it('Brieftext in Tabelle: Klonen innerhalb der Zelle', async () => {
    const src = await makeDocx([table([[p('Seitenleiste'), p('Absatz 1.') + p('Absatz 2.')]]), p('Mit freundlichen Grüßen')]);
    const tpl = await roles(src, { 'Absatz 1.': 'brieftext', 'Absatz 2.': 'brieftext' });
    const { data, problems } = await fillTemplate(src, tpl, { ...LETTER, absaetze: ['X1.', 'X2.', 'X3.'] });
    expect(problems).toEqual([]);
    expect((await docxParagraphTexts(data)).filter((x) => x.where === 'tabelle').map((x) => x.text)).toEqual(['Seitenleiste', 'X1.', 'X2.', 'X3.']);
  });
});

describe('Datum', () => {
  it.each([
    ['München, 3. März 2026', 'München, 17. Dezember 2026'],
    ['München, den 03. März 2026', 'München, den 17. Dezember 2026'],
    ['03.03.2026', '17.12.2026'],
    ['3.3.26', '17.12.26'],
    ['Berlin, 2026-03-03', 'Berlin, 2026-12-17'],
    ['March 3, 2026', 'December 17, 2026'],
    ['3rd March 2026', '17th December 2026'],
    ['Hamburg, den', 'Hamburg, den 17. Dezember 2026'],
    ['Datum', '17. Dezember 2026'],
  ])('%s -> %s', (from, to) => {
    expect(dateLikeTemplate(from, TODAY)).toBe(to);
  });
  it('einstellige Tage bleiben einstellig', () => {
    expect(dateLikeTemplate('1.2.2025', { y: 2026, m: 1, d: 5 })).toBe('5.1.2026');
  });
});

describe('Englisches Anschreiben in deutscher Vorlage', () => {
  it('Datum und Grußformel werden englisch, Name hinter der Grußformel bleibt', async () => {
    expect(dateLikeTemplate('München, 3. März 2026', TODAY, 'en')).toBe('München, 17 December 2026');
    expect(dateLikeTemplate('München, den 3. März 2026', TODAY, 'en')).toBe('München, 17 December 2026');
    expect(dateLikeTemplate('03.03.2026', TODAY, 'en')).toBe('17.12.2026');
    expect(englishClosing('Mit freundlichen Grüßen,\nMax Muster')).toBe('Kind regards,\nMax Muster');
    expect(englishClosing('Best regards')).toBeNull();
    const src = await classicLetter();
    const tpl = await roles(src, CLASSIC_ROLES);
    const out = await fillTemplate(src, tpl, { ...LETTER, anrede: 'Dear Ms Smith,', lang: 'en' });
    expect(out.problems).toEqual([]);
    const texts = (await docxParagraphTexts(out.data)).map((x) => x.text);
    expect(texts).toContain('Kind regards');
    expect(texts).not.toContain('Mit freundlichen Grüßen');
    expect(texts.some((t) => t.includes('17 December 2026'))).toBe(true);
  });
});

describe('Prüfung der Vorlage', () => {
  it('Längenbudget, Grußformel, Schriften, Hinweise', async () => {
    const src = await classicLetter();
    const tpl = await roles(src, CLASSIC_ROLES);
    expect(budgetChars(tpl)).toBe('Erster Absatz mit mehreren Läufen und Formatierung.Zweiter Absatz zum bisherigen Brief.Dritter Absatz zum Abschluss.'.length);
    expect(closingText(tpl)).toBe('Mit freundlichen Grüßen');
    const fonts = await usedFonts(await Docx.load(src));
    expect(fonts).toEqual(['Aptos']);
    // Aptos wird im PDF durch Lato ersetzt: kein Hinweis an den Nutzer
    expect(checkTemplate(tpl, { pages: 1, fonts })).toEqual([]);
    expect(checkTemplate(tpl, { pages: 1, fonts: ['Gill Sans'] })[0].text).toContain('Gill Sans');
  });

  it('zählt nur Schriften benutzter Formatvorlagen', async () => {
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const styles = `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Lato" w:hAnsi="Lato"/></w:rPr></w:rPrDefault></w:docDefaults>`
      + '<w:style w:type="paragraph" w:default="1" w:styleId="Standard"><w:name w:val="Normal"/></w:style>'
      + '<w:style w:type="paragraph" w:styleId="Basis"><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/></w:rPr></w:style>'
      + '<w:style w:type="paragraph" w:styleId="Titel"><w:basedOn w:val="Basis"/></w:style>'
      + '<w:style w:type="paragraph" w:styleId="HTMLVorformatiert"><w:rPr><w:rFonts w:ascii="Courier" w:hAnsi="Courier"/></w:rPr></w:style></w:styles>';
    const doc = `<w:document ${W}><w:body><w:p><w:pPr><w:pStyle w:val="Titel"/></w:pPr><w:r><w:t>Hallo</w:t></w:r></w:p></w:body></w:document>`;
    const zip = new JSZip();
    zip.file('word/document.xml', doc);
    zip.file('word/styles.xml', styles);
    const fonts = await usedFonts(await Docx.load(await zip.generateAsync({ type: 'uint8array' })));
    expect(fonts).toEqual(['Georgia', 'Lato']);
  });

  it('warnt bei fehlendem Brieftext, Brieftext im Textfeld, Bild am Brieftext und mehr als zwei Seiten', async () => {
    const src = await makeDocx([textbox([p('Im Kasten')]), pRuns('Mit Bild'), pImage()], { pages: 3 });
    const none = await roles(src, {});
    expect(checkTemplate(none, { pages: 2, fonts: [] })[0].level).toBe('fehler');
    const d = await Docx.load(src);
    const paras = d.paragraphs();
    const r: Record<string, Role> = {};
    r[paras.find((x) => x.text === 'Im Kasten')!.id] = 'brieftext';
    r[paras.find((x) => x.images === 1)!.id] = 'brieftext';
    const texts = checkTemplate(toTemplateParas(paras, r), { pages: 3, fonts: [] }).map((c) => c.text).join(' ');
    expect(texts).toContain('Textfeld');
    expect(texts).toContain('Bild');
    expect(texts).toContain('3 Seiten');
    // zwei Seiten sind in Ordnung, ohne Hinweis
    expect(checkTemplate(toTemplateParas(paras, r), { pages: 2, fonts: [] }).map((c) => c.text).join(' ')).not.toContain('Seiten');
  });

  it('Calibri wird Carlito, Aptos wird Lato, Unbekanntes fehlt', () => {
    expect(checkFonts(['Calibri', 'Arial', 'Aptos', 'Gill Sans'])).toEqual({ missing: ['Gill Sans'], replaced: [{ font: 'Calibri', by: 'Carlito' }, { font: 'Aptos', by: 'Lato' }] });
  });

  it('Bildunterschriften (Tabelle mit Bild, "Abbildung …" unter Bild) sind fest, große Layout-Tabelle nicht', async () => {
    const long = 'Seit fünf Jahren konstruiere ich Baugruppen für Montageanlagen und betreue Änderungen. '.repeat(5);
    const src = await makeDocx([
      p('Erster Absatz.'),
      table([[pImage() + p('Prototyp aus meinem Startup, Version 2')]]),
      pImage(),
      p('Abbildung 3: Messaufbau im Labor'),
      table([[p(long) + pImage()]]),
    ]);
    const paras = (await Docx.load(src)).paragraphs();
    const fixed = fixedRoles(paras);
    expect(fixed[paras.find((x) => x.text.startsWith('Prototyp'))!.id]).toBe('fix');
    expect(fixed[paras.find((x) => x.text.startsWith('Abbildung'))!.id]).toBe('fix');
    expect(fixed[paras.find((x) => x.text === long)!.id]).toBeUndefined();
    expect(fixed[paras.find((x) => x.text === 'Erster Absatz.')!.id]).toBeUndefined();
  });
});

describe('Deutsches Anschreiben in englischer Vorlage', () => {
  it('übersetzt eine Bildunterschrift: Wort und Text neu, Nummernfeld und Fettdruck bleiben', async () => {
    const B = '<w:rPr><w:b/></w:rPr>';
    const caption =
      `<w:p><w:r>${B}<w:t>Figure</w:t></w:r><w:r>${B}<w:t>\u00a0</w:t></w:r>` +
      `<w:r>${B}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${B}<w:instrText xml:space="preserve"> SEQ Bild \\* ARABIC </w:instrText></w:r>` +
      `<w:r>${B}<w:fldChar w:fldCharType="separate"/></w:r><w:r>${B}<w:t>2</w:t></w:r><w:r>${B}<w:fldChar w:fldCharType="end"/></w:r>` +
      `<w:r>${B}<w:t>:</w:t></w:r><w:r>${B}<w:t xml:space="preserve">   </w:t></w:r>` +
      `<w:r><w:t>Number reading system f</w:t></w:r><w:r><w:t>or the rail industry</w:t></w:r></w:p>`;
    const src = await makeDocx([p('Bewerbung als Konstrukteur'), p('Erster Absatz.'), pImage(), caption, p('Mit freundlichen Grüßen')]);
    const tpl = await roles(src, { 'Bewerbung als Konstrukteur': 'betreff', 'Erster Absatz.': 'brieftext' });
    const cap = tpl.find((x) => x.text.startsWith('Figure'))!;
    expect(cap.role).toBe('fix');
    const out = await fillTemplate(src, tpl, { betreff: 'Bewerbung', anrede: '', absaetze: ['Neu.'], today: TODAY, captions: { [cap.id]: { label: 'Abbildung', body: 'Nummernlesesystem für die Bahnindustrie' } } });
    expect(out.problems).toEqual([]);
    expect(await texts(out.data)).toContain('Abbildung\u00a02:   Nummernlesesystem für die Bahnindustrie');
    const xml = await (await JSZip.loadAsync(out.data)).file('word/document.xml')!.async('string');
    expect(xml).toContain('SEQ Bild');
    expect(xml).toMatch(/<w:b\/><\/w:rPr><w:t[^>]*>Abbildung<\/w:t>/);
    expect(xml).not.toMatch(/<w:b\/><\/w:rPr><w:t[^>]*>Nummernlese/);
  });

  it('Datum und Grußformel werden deutsch', () => {
    expect(dateLikeTemplate('Munich, 3 March 2026', TODAY, 'de')).toBe('Munich, 17. Dezember 2026');
    expect(dateLikeTemplate('March 3rd, 2026', TODAY, 'de')).toBe('17. Dezember 2026');
    expect(dateLikeTemplate('Neubiberg, 24.06.2026', TODAY, 'de')).toBe('Neubiberg, 17.12.2026');
    expect(dateLikeTemplate('March 3, 2026', TODAY)).toBe('December 17, 2026');
    expect(germanClosing('Kind regards,')).toBe('Mit freundlichen Grüßen');
    expect(germanClosing('Kind regards,\nMax Muster')).toBe('Mit freundlichen Grüßen\nMax Muster');
    expect(germanClosing('Mit freundlichen Grüßen')).toBeNull();
  });
});
