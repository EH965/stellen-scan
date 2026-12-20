/**
 * Erzeugt die Word-Vorlagen unter Bewerbungsunterlagen: 3 Lebensläufe (mit Fotoplatz) und 3 passende Anschreiben.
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
  modern: { font: 'Calibri', body: 'Calibri', size: 22, accent: '1F3A68', muted: '5A6475', name: 52, rule: '1F3A68', caps: false },
  kompakt: { font: 'Arial', body: 'Arial', size: 19, accent: '222222', muted: '666666', name: 36, rule: 'B0B6BF', caps: true },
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
  modern: {
    name: 'Laura Beispiel',
    role: 'Softwareentwicklerin · Backend und Cloud',
    street: 'Beispielweg 5', city: '50667 Köln', phone: '+49 160 98765432', mail: 'laura.beispiel@example.de',
    web: 'github.com/laura-beispiel',
    profile: 'Backend-Entwicklerin mit drei Jahren Erfahrung in Java und Kotlin. Ich baue skalierbare Schnittstellen und Datenpipelines und bringe sie mit automatisierten Tests und CI/CD zuverlässig in Betrieb.',
    jobs: [
      { title: 'Softwareentwicklerin Backend', org: 'Beispiel Software AG, Köln', date: '01/2024 – heute', bullets: [
        'Entwicklung von REST- und Event-Schnittstellen mit Kotlin, Spring Boot und Kafka für 2 Mio. Nutzer',
        'Umzug von drei Diensten in Kubernetes (AWS EKS), Antwortzeiten um 40 % gesenkt',
        'Einführung von Contract-Tests, Fehler in Produktion im ersten Halbjahr halbiert',
      ] },
      { title: 'Junior-Entwicklerin', org: 'Muster Digital GmbH, Düsseldorf', date: '09/2022 – 12/2023', bullets: [
        'Weiterentwicklung eines Buchungssystems in Java 17 und PostgreSQL im Scrum-Team',
        'Aufbau von Monitoring mit Prometheus und Grafana',
      ] },
      { title: 'Werkstudentin Softwareentwicklung', org: 'Muster Digital GmbH, Düsseldorf', date: '04/2021 – 08/2022', bullets: [] },
    ],
    edu: [
      { title: 'B.Sc. Informatik', org: 'Universität zu Köln', date: '10/2018 – 08/2022', bullets: ['Bachelorarbeit: Verteilte Ablaufverfolgung in Microservices (Note 1,7)'] },
    ],
    skills: [
      ['Sprachen und Frameworks', 'Kotlin, Java, Spring Boot, Python, SQL'],
      ['Cloud und Betrieb', 'AWS, Kubernetes, Docker, Terraform, GitHub Actions, Kafka'],
      ['Arbeitsweise', 'Scrum, Code Reviews, testgetriebene Entwicklung'],
      ['Sprachen', 'Deutsch (Muttersprache), Englisch (fließend, C1), Spanisch (B1)'],
    ],
    extra: ['Engagement', 'Mitorganisatorin der Kölner Java User Group'],
    town: 'Köln',
  },
  kompakt: {
    name: 'Jonas Muster',
    role: 'Elektroingenieur (M.Sc.) · Berufseinstieg Leistungselektronik',
    street: 'Am Musterpark 3', city: '70173 Stuttgart', phone: '+49 171 1234567', mail: 'jonas.muster@example.de',
    web: 'linkedin.com/in/jonas-muster',
    profile: 'Absolvent der Elektrotechnik mit Schwerpunkt Leistungselektronik. Praxis aus Werkstudententätigkeit und Masterarbeit in der Entwicklung von DC/DC-Wandlern für Elektrofahrzeuge.',
    jobs: [
      { title: 'Masterand Leistungselektronik', org: 'Beispiel Automotive GmbH, Stuttgart', date: '03/2026 – 09/2026', bullets: [
        'Entwurf und Aufbau eines 11-kW-DC/DC-Wandlers mit SiC-MOSFETs, Wirkungsgrad 97,8 %',
        'Simulation in PLECS und LTspice, Layout in Altium Designer, Messungen im Labor',
      ] },
      { title: 'Werkstudent Hardwareentwicklung', org: 'Beispiel Automotive GmbH, Stuttgart', date: '10/2024 – 02/2026', bullets: [
        'Inbetriebnahme und Test von Steuergeräten, Testskripte in Python',
      ] },
      { title: 'Praktikum Elektronikentwicklung', org: 'Muster Sensorik GmbH, Karlsruhe', date: '03/2023 – 08/2023', bullets: [] },
    ],
    edu: [
      { title: 'M.Sc. Elektrotechnik und Informationstechnik', org: 'Universität Stuttgart', date: '10/2024 – 09/2026', bullets: ['Schwerpunkt Leistungselektronik und elektrische Antriebe, Note 1,6'] },
      { title: 'B.Sc. Elektrotechnik', org: 'Karlsruher Institut für Technologie (KIT)', date: '10/2020 – 09/2024', bullets: [] },
    ],
    skills: [
      ['Software', 'Altium Designer, PLECS, LTspice, MATLAB/Simulink, Python'],
      ['Labor', 'Oszilloskop, Leistungsanalysator, Wärmebildkamera, Löten (SMD)'],
      ['Sprachen', 'Deutsch (Muttersprache), Englisch (C1)'],
    ],
    extra: null,
    town: 'Stuttgart',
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
  modern: {
    firm: ['Muster Cloud Solutions GmbH', 'Herrn Thomas Beispiel', 'Rheinallee 20', '40221 Düsseldorf'],
    subject: 'Bewerbung als Backend Developer (Kotlin)',
    salutation: 'Sehr geehrter Herr Beispiel,',
    body: [
      'Ihre Anzeige für einen Backend Developer mit Kotlin und Kafka beschreibt ziemlich genau meinen Alltag der letzten zwei Jahre. Als Softwareentwicklerin bei der Beispiel Software AG baue ich Schnittstellen und Datenpipelines für eine Plattform mit zwei Millionen Nutzern.',
      'Zuletzt habe ich drei Dienste nach Kubernetes auf AWS umgezogen und dabei Caching und Datenbankabfragen überarbeitet. Die Antwortzeiten sanken um 40 Prozent. Mit Contract-Tests zwischen den Teams haben wir die Fehler in Produktion im ersten Halbjahr halbiert.',
      'Mir ist wichtig, dass Software im Betrieb verständlich bleibt. Deshalb schreibe ich zu jedem Dienst Metriken, Alarme und eine kurze Betriebsanleitung. Neue Kolleginnen und Kollegen arbeite ich gern ein, zuletzt zwei Werkstudierende, die heute eigene Features verantworten.',
      'An Ihrer Stelle reizt mich vor allem der Aufbau der neuen Event-Architektur. Ich arbeite gern eng mit Produkt und Betrieb zusammen und übernehme Verantwortung für einen Dienst von der ersten Zeile bis zum Monitoring.',
      'Ich bin ab dem 1. April verfügbar und zeige Ihnen gern in einem Gespräch, wie ich an die neue Event-Architektur herangehen würde.',
    ],
    attachments: 'Anlagen: Lebenslauf, Arbeitszeugnisse',
  },
  kompakt: {
    firm: ['Beispiel E-Mobility AG', 'Frau Anna Beispiel', 'Hauptstraße 1', '71034 Böblingen'],
    subject: 'Bewerbung als Entwicklungsingenieur Leistungselektronik (Berufseinstieg)',
    salutation: 'Sehr geehrte Frau Beispiel,',
    body: [
      'im September schließe ich mein Masterstudium der Elektrotechnik an der Universität Stuttgart mit dem Schwerpunkt Leistungselektronik ab. In meiner Masterarbeit bei der Beispiel Automotive GmbH habe ich einen 11-kW-DC/DC-Wandler mit SiC-MOSFETs entworfen, aufgebaut und vermessen.',
      'Der Wandler erreicht einen Wirkungsgrad von 97,8 Prozent. Dafür habe ich die Schaltung in PLECS und LTspice simuliert, die Leiterplatte in Altium Designer gezeichnet und die Messungen im Labor selbst durchgeführt. Als Werkstudent habe ich zuvor Steuergeräte in Betrieb genommen und Prüfabläufe mit Python automatisiert.',
      'Im Studium habe ich zusätzlich im Formula-Student-Team die Batterieüberwachung für unser Elektrofahrzeug mitentwickelt. Dort habe ich gelernt, unter Zeitdruck im Team zu arbeiten und Entscheidungen sauber zu dokumentieren.',
      'Bei der Beispiel E-Mobility AG möchte ich an Ladesystemen für Elektrofahrzeuge mitarbeiten und meine Erfahrung mit Simulation, Layout und Messtechnik von Anfang an in echten Projekten einsetzen.',
      'Ich stehe ab Oktober zur Verfügung und freue mich auf ein Gespräch.',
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
  const margin = key === 'kompakt' ? cm(1.8) : cm(2);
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
    new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: p.role, font: s.body, size: s.size + 2, color: key === 'modern' ? '3A64B0' : s.muted })] }),
    new Paragraph({ spacing: { after: 0 }, children: [contact(`${p.street}, ${p.city}`)] }),
    new Paragraph({ spacing: { after: 0 }, children: [contact(`${p.phone}  ·  ${p.mail}`)] }),
    new Paragraph({ spacing: { after: 0 }, children: [contact(p.web)] }),
    new Paragraph({ spacing: { after: key === 'kompakt' ? 120 : 360 }, children: [] }),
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
  const names = { klassisch: 'Klassisch', modern: 'Modern', kompakt: 'Kompakt' };
  for (const key of Object.keys(STYLES)) {
    fs.writeFileSync(path.join(outDir, `Lebenslauf-${names[key]}.docx`), await Packer.toBuffer(cv(key)));
    fs.writeFileSync(path.join(outDir, `Anschreiben-${names[key]}.docx`), await Packer.toBuffer(letter(key)));
  }
  console.log('fertig:', fs.readdirSync(outDir).join(', '));
})();
