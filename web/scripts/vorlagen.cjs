/**
 * Erzeugt die Word-Vorlagen "Klassisch" unter Bewerbungsunterlagen: Lebenslauf (mit Fotoplatz) und passendes Anschreiben.
 * Modern und Kreativ sind von Hand in Word gestaltet und liegen direkt in web/vorlagen.
 * Lesbar für Bewerbersysteme (ATS): einspaltig, echter Text statt Textfelder, Kontaktdaten im Text statt in der
 * Kopfzeile, übliche Überschriften, Standardschriften. Die Anschreiben taugen als "Anschreiben 1" (Layout-Vorlage).
 *
 * Aufruf (docx nur zum Erzeugen nötig, nicht Teil der Webseite):
 *   npm i --no-save docx@9 && node scripts/vorlagen.cjs <Ordner mit foto.png> <Zielordner>
 */
const fs = require('fs');
const path = require('path');
const {
  AlignmentType, BorderStyle, Document, HorizontalPositionAlign, HorizontalPositionRelativeFrom, ImageRun, LevelFormat,
  Packer, Paragraph, TabStopType, TextRun, TextWrappingSide, TextWrappingType, VerticalPositionAlign,
  VerticalPositionRelativeFrom,
} = require('docx');

const [, , srcDir, outDir] = process.argv;
const PHOTO = fs.readFileSync(path.join(srcDir, 'foto.png'));
const cm = (x) => Math.round(x * 567); // Zentimeter in Twips
const A4 = { width: 11906, height: 16838 };

// ---------------------------------------------------------------- Stile

const STYLES = {
  klassisch: { font: 'Cambria', body: 'Calibri', size: 22, accent: '000000', muted: '555555', name: 44, rule: '000000', caps: true },
};

// ---------------------------------------------------------------- Beispielpersonen

const PEOPLE = {
  klassisch: {
    name: 'Max Mustermann',
    role: 'Maschinenbauingenieur (M.Sc.) · Konstruktion und Entwicklung',
    street: 'Musterstraße 12', city: '80331 München', phone: '+49 151 23456789', mail: 'max.mustermann@example.de',
    web: 'linkedin.com/in/max-mustermann',
    profile: 'Maschinenbauingenieur mit fünf Jahren Erfahrung in der Konstruktion von Baugruppen für Sondermaschinen. Ich verantworte Bauteile vom ersten Konzept über Berechnung und Zeichnung bis zur Inbetriebnahme beim Kunden.',
    jobs: [
      { title: 'Konstruktionsingenieur', org: 'Muster Maschinenbau GmbH, München', date: '04/2023 – heute', bullets: [
        'Konstruktion von Greifer- und Handhabungsbaugruppen für Montageanlagen in SolidWorks',
        'Festigkeitsnachweise mit FEM (ANSYS) und Toleranzrechnung, Fertigungszeichnungen nach GD&T',
        'Fachliche Leitung von zwei Kundenprojekten mit je 1,2 Mio. € Auftragsvolumen',
        'Senkung der Herstellkosten einer Baureihe um 14 % durch Gleichteile und fertigungsgerechte Gestaltung',
      ] },
      { title: 'Entwicklungsingenieur', org: 'Beispiel Antriebstechnik AG, Augsburg', date: '10/2021 – 03/2023', bullets: [
        'Auslegung von Getriebestufen und Wellen-Naben-Verbindungen, Lebensdauerberechnung nach DIN 743',
        'Planung und Auswertung von Prüfstandsversuchen, Abstimmung mit Versuch und Qualitätssicherung',
      ] },
    ],
    edu: [
      { title: 'M.Sc. Maschinenwesen, Schwerpunkt Produktentwicklung', org: 'Technische Universität München', date: '10/2019 – 09/2021', bullets: ['Masterarbeit: Topologieoptimierung eines Roboterarms für den 3D-Druck (Note 1,3)'] },
      { title: 'B.Sc. Maschinenbau', org: 'Hochschule München', date: '10/2016 – 09/2019', bullets: [] },
    ],
    skills: [
      ['CAD und Berechnung', 'SolidWorks, Siemens NX, ANSYS Mechanical, KISSsoft, MATLAB'],
      ['Methoden', 'GD&T, FMEA, Toleranzrechnung, DIN 743, Maschinenrichtlinie'],
      ['Sprachen', 'Deutsch (Muttersprache), Englisch (verhandlungssicher, C1), Französisch (Grundkenntnisse)'],
    ],
    extra: ['Interessen', 'Rennradfahren, Modellbau, Mentor im Deutschlandstipendium'],
    town: 'München',
  },
};

const LETTERS = {
  klassisch: {
    firm: ['Beispiel Robotik GmbH', 'Frau Erika Muster', 'Industriestraße 7', '86150 Augsburg'],
    subject: 'Bewerbung als Konstrukteur Sondermaschinenbau, Kennziffer 2026-117',
    salutation: 'Sehr geehrte Frau Muster,',
    body: [
      'seit fünf Jahren konstruiere ich Baugruppen für Montage- und Handhabungsanlagen, derzeit als Konstruktionsingenieur bei der Muster Maschinenbau GmbH. Bei Ihnen möchte ich Baugruppen vom Konzept bis zur Inbetriebnahme verantworten und dabei eng mit Fertigung und Kunden arbeiten.',
      'In meiner aktuellen Position entwickle ich Greifer und Zuführsysteme in SolidWorks, rechne kritische Bauteile mit ANSYS nach und erstelle die Fertigungszeichnungen nach GD&T. Bei zwei Kundenprojekten mit je 1,2 Millionen Euro Auftragsvolumen war ich fachlich verantwortlich und habe die Abnahme beim Kunden begleitet.',
      'Besonders wichtig ist mir fertigungsgerechte Konstruktion. Durch Gleichteile und vereinfachte Schweißbaugruppen habe ich die Herstellkosten einer Baureihe um 14 Prozent gesenkt. Diese Erfahrung möchte ich bei der Beispiel Robotik GmbH in die Weiterentwicklung Ihrer Roboterzellen einbringen.',
      'Neben der Technik liegt mir die Abstimmung mit anderen Abteilungen. Ich bespreche Konzepte früh mit Fertigung, Einkauf und Elektrokonstruktion, damit Änderungen nicht erst auf der Baustelle auffallen. Bei Inbetriebnahmen im Ausland habe ich Kunden in Englisch geschult und Probleme vor Ort gelöst.',
      'Ich kann die Stelle mit drei Monaten Kündigungsfrist antreten. Meine Gehaltsvorstellung liegt bei 72.000 Euro im Jahr. Gern stelle ich Ihnen meine Projekte in einem persönlichen Gespräch vor.',
    ],
    attachments: 'Anlagen: Lebenslauf, Zeugnisse',
  },
};

const DATE = '20.12.2026';

// ---------------------------------------------------------------- Bausteine

function heading(s, text) {
  return new Paragraph({
    spacing: { before: 280, after: 100 },
    keepNext: true,
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: s.rule, space: 2 } },
    children: [new TextRun({ text: s.caps ? text.toUpperCase() : text, font: s.font, size: s.size + 4, bold: true, color: s.accent, characterSpacing: s.caps ? 20 : 0 })],
  });
}

function entry(s, e, width) {
  const out = [
    new Paragraph({
      spacing: { before: 140, after: 20 },
      keepNext: true,
      tabStops: [{ type: TabStopType.RIGHT, position: width }],
      children: [
        new TextRun({ text: e.title, bold: true, font: s.body, size: s.size }),
        new TextRun({ text: `\t${e.date}`, font: s.body, size: s.size - 2, color: s.muted }),
      ],
    }),
    new Paragraph({ spacing: { after: 40 }, keepNext: e.bullets.length > 0, children: [new TextRun({ text: e.org, font: s.body, size: s.size, color: s.muted, italics: true })] }),
  ];
  for (const b of e.bullets) {
    out.push(new Paragraph({ numbering: { reference: 'punkte', level: 0 }, spacing: { after: 20 }, children: [new TextRun({ text: b, font: s.body, size: s.size })] }));
  }
  return out;
}

const numbering = { config: [{ reference: 'punkte', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 340, hanging: 220 } } } }] }] };

function cv(key) {
  const s = STYLES[key];
  const p = PEOPLE[key];
  const margin = cm(2);
  const width = A4.width - 2 * margin;
  const photo = new ImageRun({
    type: 'png',
    data: PHOTO,
    transformation: { width: 113, height: 151 }, // 3 x 4 cm
    altText: { title: 'Bewerbungsfoto', description: 'Platz für dein Bewerbungsfoto', name: 'Foto' },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.MARGIN, align: HorizontalPositionAlign.RIGHT },
      verticalPosition: { relative: VerticalPositionRelativeFrom.MARGIN, align: VerticalPositionAlign.TOP },
      wrap: { type: TextWrappingType.SQUARE, side: TextWrappingSide.LEFT },
      margins: { left: 180000, bottom: 90000 },
    },
  });
  const contact = (t) => new TextRun({ text: t, font: s.body, size: s.size - 1, color: s.muted });
  const children = [
    new Paragraph({ spacing: { after: 60 }, children: [photo, new TextRun({ text: p.name, font: s.font, size: s.name, bold: true, color: s.accent })] }),
    new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: p.role, font: s.body, size: s.size + 2, color: s.muted })] }),
    new Paragraph({ spacing: { after: 0 }, children: [contact(`${p.street}, ${p.city}`)] }),
    new Paragraph({ spacing: { after: 0 }, children: [contact(`${p.phone}  ·  ${p.mail}`)] }),
    new Paragraph({ spacing: { after: 0 }, children: [contact(p.web)] }),
    new Paragraph({ spacing: { after: 360 }, children: [] }),
    heading(s, 'Profil'),
    new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: p.profile, font: s.body, size: s.size })] }),
    heading(s, 'Berufserfahrung'),
    ...p.jobs.flatMap((e) => entry(s, e, width)),
    heading(s, 'Ausbildung'),
    ...p.edu.flatMap((e) => entry(s, e, width)),
    heading(s, 'Kenntnisse'),
    ...p.skills.map(([k, v]) => new Paragraph({
      spacing: { after: 50 },
      children: [new TextRun({ text: `${k}: `, bold: true, font: s.body, size: s.size }), new TextRun({ text: v, font: s.body, size: s.size })],
    })),
  ];
  if (p.extra) {
    children.push(heading(s, p.extra[0]));
    children.push(new Paragraph({ children: [new TextRun({ text: p.extra[1], font: s.body, size: s.size })] }));
  }
  children.push(new Paragraph({ spacing: { before: 360 }, children: [new TextRun({ text: `${p.town}, ${DATE}`, font: s.body, size: s.size, color: s.muted })] }));
  return new Document({
    creator: 'Stellen-Scan',
    title: `Lebenslauf ${p.name}`,
    styles: { default: { document: { run: { font: s.body, size: s.size } } } },
    numbering,
    sections: [{ properties: { page: { size: A4, margin: { top: margin, bottom: margin, left: margin, right: margin } } }, children }],
  });
}

function letter(key) {
  const s = STYLES[key];
  const p = PEOPLE[key];
  const l = LETTERS[key];
  const left = cm(2.5);
  const right = cm(2);
  const width = A4.width - left - right;
  const run = (text, o = {}) => new TextRun({ text, font: s.body, size: s.size, ...o });
  const line = (text, o = {}, pa = {}) => new Paragraph({ spacing: { after: 0 }, ...pa, children: [run(text, o)] });
  const children = [];
  // Absender: Name groß wie im Lebenslauf, darunter Kontakt in einer Zeile (passt zum Lebenslauf derselben Reihe)
  children.push(new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: p.name, font: s.font, size: Math.round(s.name * 0.8), bold: true, color: s.accent })] }));
  children.push(new Paragraph({
    spacing: { after: 480 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: s.rule, space: 4 } },
    children: [run(`${p.street}, ${p.city}  ·  ${p.phone}  ·  ${p.mail}`, { size: s.size - 2, color: s.muted })],
  }));
  // Empfänger
  for (const f of l.firm) children.push(line(f));
  // Datum rechts
  children.push(new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 480, after: 360 }, children: [run(`${p.town}, ${DATE}`)] }));
  children.push(new Paragraph({ spacing: { after: 280 }, children: [run(l.subject, { bold: true, color: s.accent })] }));
  children.push(new Paragraph({ spacing: { after: 200 }, children: [run(l.salutation)] }));
  for (const b of l.body) {
    children.push(new Paragraph({ spacing: { after: 160, line: 276 }, alignment: AlignmentType.LEFT, children: [run(b)] }));
  }
  children.push(new Paragraph({ spacing: { before: 120, after: 720 }, children: [run('Mit freundlichen Grüßen')] }));
  children.push(line(p.name));
  children.push(new Paragraph({ spacing: { before: 360 }, children: [run(l.attachments, { size: s.size - 2, color: s.muted })] }));
  return new Document({
    creator: 'Stellen-Scan',
    title: `Anschreiben ${p.name}`,
    styles: { default: { document: { run: { font: s.body, size: s.size } } } },
    sections: [{ properties: { page: { size: A4, margin: { top: cm(2), bottom: cm(2), left, right } } }, children }],
  });
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const names = { klassisch: 'Klassisch' };
  for (const key of Object.keys(STYLES)) {
    fs.writeFileSync(path.join(outDir, `Lebenslauf-${names[key]}.docx`), await Packer.toBuffer(cv(key)));
    fs.writeFileSync(path.join(outDir, `Anschreiben-${names[key]}.docx`), await Packer.toBuffer(letter(key)));
  }
  console.log('fertig:', fs.readdirSync(outDir).join(', '));
})();
