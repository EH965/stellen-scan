/**
 * Testvorlagen für die Unit-Tests: kleine, gültige DOCX-Dateien mit den typischen Fallstricken echter Anschreiben
 * (Text über mehrere Läufe verteilt, Absender und Empfänger in Textfeldern, Datum im Textfeld, Unterschrift als Bild,
 * Layout nur mit Leerzeilen, Kopf- und Fußzeile). Nur für Tests, wird von der App nicht geladen.
 */
import JSZip from 'jszip';

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" ' +
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" ' +
  'xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" ' +
  'xmlns:v="urn:schemas-microsoft-com:vml" ' +
  'xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" ' +
  'mc:Ignorable="w14"';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Absatz mit einem Lauf, optional fett oder mit Schrift. */
export const p = (text: string, opts: { bold?: boolean; font?: string; style?: string } = {}) => {
  const rPr = [opts.bold ? '<w:b/>' : '', opts.font ? `<w:rFonts w:ascii="${opts.font}" w:hAnsi="${opts.font}"/>` : ''].join('');
  const pPr = opts.style ? `<w:pPr><w:pStyle w:val="${opts.style}"/></w:pPr>` : '';
  if (!text) return `<w:p>${pPr}</w:p>`;
  return `<w:p w14:paraId="1A2B3C4D">${pPr}<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;
};

/** Absatz, dessen Text über mehrere Läufe mit verschiedener Formatierung verteilt ist (wie Word es oft speichert). */
export const pRuns = (...parts: string[]) =>
  `<w:p><w:pPr><w:spacing w:after="120"/></w:pPr>${parts
    .map((t, i) => `<w:r><w:rPr>${i === 0 ? '<w:sz w:val="22"/>' : '<w:i/>'}</w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>${i === 0 ? '<w:proofErr w:type="spellStart"/>' : ''}`)
    .join('')}</w:p>`;

const IMAGE = (id: number) =>
  `<w:drawing><wp:inline><wp:extent cx="1800000" cy="600000"/><wp:docPr id="${id}" name="Unterschrift"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:blipFill><a:blip r:embed="rIdImg"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;

/** Absatz nur mit der Unterschrift als Bild. */
export const pImage = () => `<w:p><w:r>${IMAGE(10)}</w:r></w:p>`;

/** Textfeld (Form) mit Absätzen, wie neues Word es speichert: mc:Choice (wps) plus mc:Fallback (VML) als Kopie.
 *  Lage und Größe in cm ab Seitenrand, damit LibreOffice es auch im PDF an die richtige Stelle setzt. */
export const textbox = (paras: string[], name = 'Textfeld', pos: { x: number; y: number; w: number; h: number } = { x: 2.5, y: 2, w: 8, h: 3 }) => {
  const emu = (cm: number) => Math.round(cm * 360000);
  const content = `<w:txbxContent>${paras.join('')}</w:txbxContent>`;
  const anchor = `<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="251659264" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${emu(pos.x)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${emu(pos.y)}</wp:posOffset></wp:positionV><wp:extent cx="${emu(pos.w)}" cy="${emu(pos.h)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${20 + Math.round(pos.x * 10)}" name="${name}"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(pos.w)}" cy="${emu(pos.h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></wps:spPr><wps:txbx>${content}</wps:txbx><wps:bodyPr rot="0" vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"><a:noAutofit/></wps:bodyPr></wps:wsp></a:graphicData></a:graphic></wp:anchor>`;
  const vml = `<w:pict><v:shape style="position:absolute;margin-left:${pos.x}cm;margin-top:${pos.y}cm;width:${pos.w}cm;height:${pos.h}cm;z-index:1;mso-position-horizontal-relative:page;mso-position-vertical-relative:page" stroked="f" filled="f"><v:textbox inset="0,0,0,0">${content}</v:textbox></v:shape></w:pict>`;
  return `<w:p><w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing>${anchor}</w:drawing></mc:Choice><mc:Fallback>${vml}</mc:Fallback></mc:AlternateContent></w:r></w:p>`;
};

export const table = (cells: string[][]) =>
  `<w:tbl><w:tblPr/><w:tblGrid/>${cells.map((row) => `<w:tr>${row.map((c) => `<w:tc>${c}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;

/** DOCX mit Brief, optional Kopf- und Fußzeile und Bild. */
export async function makeDocx(body: string[], opts: { header?: string[]; footer?: string[]; pages?: number; theme?: string } = {}): Promise<Uint8Array> {
  const zip = new JSZip();
  const hasHeader = Boolean(opts.header);
  const hasFooter = Boolean(opts.footer);
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>${hasHeader ? '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' : ''}${hasFooter ? '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' : ''}<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`,
  );
  zip.file('docProps/app.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Pages>${opts.pages ?? 1}</Pages></Properties>`);
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdImg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>${hasHeader ? '<Relationship Id="rIdH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' : ''}${hasFooter ? '<Relationship Id="rIdF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' : ''}</Relationships>`,
  );
  // 1x1-PNG
  zip.file('word/media/image1.png', Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0)));
  const sect = `<w:sectPr>${hasHeader ? '<w:headerReference w:type="default" r:id="rIdH"/>' : ''}${hasFooter ? '<w:footerReference w:type="default" r:id="rIdF"/>' : ''}<w:pgSz w:w="11906" w:h="16838"/></w:sectPr>`;
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body.join('')}${sect}</w:body></w:document>`);
  if (opts.header) zip.file('word/header1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${NS}>${opts.header.join('')}</w:hdr>`);
  if (opts.footer) zip.file('word/footer1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NS}>${opts.footer.join('')}</w:ftr>`);
  if (opts.theme) {
    zip.file('word/theme/theme1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:themeElements><a:fontScheme><a:majorFont><a:latin typeface="${opts.theme}"/></a:majorFont><a:minorFont><a:latin typeface="${opts.theme}"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>`);
  }
  return zip.generateAsync({ type: 'uint8array' });
}

/** Ein typisches Anschreiben: Absender und Datum im Textfeld rechts, Empfänger im Textfeld links, Brieftext mit
 *  Leerzeilen dazwischen, Grußformel, Unterschrift als Bild, Name, Kopf- und Fußzeile. */
export function classicLetter() {
  return makeDocx(
    [
      textbox([p('Max Muster', { bold: true }), p('Bahnhofstraße 5'), p('80335 München'), p(''), p('München, 3. März 2026')], 'Absender', { x: 13, y: 2, w: 6, h: 3.5 }),
      textbox([p('Beispiel GmbH'), p('Frau Erika Beispiel'), p('Industriestraße 7'), p('70565 Stuttgart')], 'Empfänger', { x: 2.5, y: 5, w: 8, h: 3 }),
      ...Array.from({ length: 9 }, () => p('')),
      p('Bewerbung als Konstrukteur', { bold: true }),
      p(''),
      pRuns('Sehr geehrte ', 'Frau Beispiel,'),
      p(''),
      pRuns('Erster Absatz mit ', 'mehreren Läufen und ', 'Formatierung.'),
      p(''),
      p('Zweiter Absatz zum bisherigen Brief.'),
      p(''),
      p('Dritter Absatz zum Abschluss.'),
      p(''),
      p('Mit freundlichen Grüßen'),
      pImage(),
      p('Max Muster'),
    ],
    { header: [p('Max Muster · Bewerbung')], footer: [p('Telefon 0170 000000 · max@example.org')], theme: 'Aptos' },
  );
}
