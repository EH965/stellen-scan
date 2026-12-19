import { describe, expect, it } from 'vitest';
import { addressFitsPlace, addressFromImpressum, addressFromPlace, adTextFromHtml, baDetailsUrl, baRefnr, impressumUrl, loadPosting, type Deps } from './posting';

const LONG = 'Ihre Aufgaben: Sie konstruieren Baugruppen für Sondermaschinen in CATIA V5 und begleiten die Fertigung. '.repeat(6);
const BA_URL = 'https://www.arbeitsagentur.de/jobsuche/jobdetail/10001-1004176417-S';

const ad = (body: string, extra = '') => `<html><head>${extra}</head><body><nav>Menü Karriere Über uns</nav><div id="cookie-banner">Wir verwenden Cookies. Alle akzeptieren</div><main><h1>Konstrukteur (m/w/d)</h1><p>${body}</p></main><footer>Impressum Datenschutz</footer></body></html>`;

function deps(over: Partial<Deps> & { html?: Record<string, string | null>; ba?: Record<string, unknown> | null } = {}): Deps & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    getHtml: over.getHtml ?? (async (url) => {
      calls.push(`html:${url}`);
      const h = over.html?.[url];
      if (h === undefined) throw new Error('offline');
      return h;
    }),
    getBa: over.getBa ?? (async (ref) => {
      calls.push(`ba:${ref}`);
      return over.ba ?? null;
    }),
    render: over.render,
  };
}

describe('Arbeitsagentur', () => {
  it('Referenznummer und Base64-Adresse', () => {
    expect(baRefnr(BA_URL)).toBe('10001-1004176417-S');
    expect(baDetailsUrl('10001-1004176417-S')).toBe('https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v4/jobdetails/MTAwMDEtMTAwNDE3NjQxNy1T');
    expect(baRefnr('https://firma.de/jobs/1')).toBeNull();
  });

  it('normale BA-Stelle: Beschreibung direkt aus der Schnittstelle', async () => {
    const d = deps({ ba: { firma: 'Beispiel GmbH', stellenangebotsTitel: 'Konstrukteur', stellenangebotsBeschreibung: `**Aufgaben**\n${LONG}`, stellenlokationen: [{ adresse: { strasse: 'Weg', hausnummer: '1', plz: '71665', ort: 'Vaihingen' } }] } });
    const r = await loadPosting({ url: BA_URL }, d);
    expect(r.candidates.map((c) => c.source)).toEqual(['arbeitsagentur']);
    expect(r.candidates[0].text).not.toContain('**');
    expect(r.ba).toMatchObject({ firma: 'Beispiel GmbH', arbeitsort: 'Weg 1, 71665 Vaihingen', externeUrl: null });
    expect(d.calls).toEqual(['ba:10001-1004176417-S']);
  });

  it('BA-Stelle mit externeUrl: Originalanzeige zuerst, BA-Text als Kurztext dahinter', async () => {
    const ld = `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Konstrukteur', description: `<p>${LONG}</p>`, hiringOrganization: { name: 'Original AG' }, identifier: { value: 'REF-9' } })}</script>`;
    const d = deps({
      ba: { firma: 'Original AG', stellenangebotsBeschreibung: 'Bewerbung bitte über unsere Webseite.', externeUrl: 'https://original.example/job/9' },
      html: { 'https://original.example/job/9': ad('kurz', ld) },
    });
    const r = await loadPosting({ url: BA_URL }, d);
    expect(r.candidates.map((c) => c.source)).toEqual(['anzeige', 'kurztext']);
    expect(r.candidates[0].text).toContain('Firma: Original AG');
    expect(r.candidates[0].text).toContain('Referenznummer: REF-9');
    expect(r.candidates[0].url).toBe('https://original.example/job/9');
  });

  it('Originalanzeige offline: Browser versucht, dann Kurztext der Arbeitsagentur', async () => {
    const d = deps({
      ba: { stellenangebotsBeschreibung: 'Kurzer Hinweis auf die Stelle.', externeURL: 'https://offline.example/job' },
      render: async () => null,
    });
    const r = await loadPosting({ url: BA_URL }, d);
    expect(r.candidates.map((c) => c.source)).toEqual(['kurztext']);
    expect(r.tried).toEqual(['arbeitsagentur', 'anzeige-nicht-erreichbar', 'browser-ohne-text']);
  });

  it('alles scheitert: keine Kandidaten, Nutzer fügt selbst ein (manueller Rückfall)', async () => {
    const r = await loadPosting({ url: BA_URL }, deps({ ba: null }));
    expect(r.candidates).toEqual([]);
    expect(r.tried).toEqual(['arbeitsagentur-nicht-erreichbar']);
  });
});

describe('Originalanzeige', () => {
  it('Seitentext ohne Menü, Cookie-Banner und Fußzeile', () => {
    const t = adTextFromHtml(ad(LONG));
    expect(t).toContain('Konstrukteur (m/w/d)');
    expect(t).toContain('CATIA V5');
    expect(t).not.toContain('Cookies');
    expect(t).not.toContain('Impressum');
    expect(t).not.toContain('Menü');
  });

  it('Seite, die nur per JavaScript lädt, liefert keinen Text; dann Browser', async () => {
    const d = deps({ html: { 'https://spa.example/job': '<html><body><div id="root"></div><script>app()</script></body></html>' }, render: async () => `Gerendert ${LONG}` });
    const r = await loadPosting({ url: 'https://spa.example/job' }, d);
    expect(r.candidates.map((c) => c.source)).toEqual(['browser']);
  });

  it('Karriereseiten-Stelle mit eigenem Link', async () => {
    const d = deps({ html: { 'https://firma.example/jobs/42': ad(LONG) } });
    const r = await loadPosting({ url: 'https://firma.example/jobs/42' }, d);
    expect(r.candidates[0].source).toBe('anzeige');
    expect(r.ba).toBeNull();
  });
});

describe('Beschreibung in mehreren Blöcken (SAP SuccessFactors)', () => {
  it('nimmt alle Blöcke mit itemprop="description", nicht nur den ersten', () => {
    const firma = 'Wir sind ein Engineering-Dienstleister mit vielen Standorten und langer Erfahrung. '.repeat(3);
    const aufgaben = 'Was Sie erwartet: Entwicklung von Systemkonzepten für mechatronische Systeme und deren Validierung. '.repeat(3);
    const html = `<html><body><div itemscope itemtype="http://schema.org/JobPosting"><span itemprop="description"><p>${firma}</p></span><span itemprop="description"><div><p>${aufgaben}</p></div></span></div></body></html>`;
    const text = adTextFromHtml(html);
    expect(text).toContain('Engineering-Dienstleister');
    expect(text).toContain('Systemkonzepten');
  });
});

describe('Anschrift ohne Anzeige', () => {
  it('findet den Impressum-Link und die Anschrift darin', () => {
    expect(impressumUrl('<a href="/de/impressum">IMPRESSUM</a>', 'https://www.firma.de/de')).toBe('https://www.firma.de/de/impressum');
    expect(impressumUrl('<a href="/kontakt">Kontakt</a>', 'https://www.firma.de/')).toBeNull();
    const html = '<h1>Impressum</h1><p>Anbieterkennzeichnung<br>SCANLAB GmbH<br>Siemensstr. 2a<br>82178 Puchheim<br>Telefon +49 89 0</p>';
    expect(addressFromImpressum(html)).toEqual(['Siemensstr. 2a', '82178 Puchheim']);
    expect(addressFromImpressum('<p>Beispiel AG, Hauptstraße 12, 71139 Ehningen</p>')).toEqual(['Hauptstraße 12', '71139 Ehningen']);
    expect(addressFromImpressum('<p>Postfach 1234<br>80001 München</p>')).toEqual([]);
  });

  it('Impressum nur, wenn es zum Arbeitsort passt; sonst PLZ und Ort der Anzeige', () => {
    expect(addressFitsPlace(['Siemensstr. 2a', '82178 Puchheim'], 'SCANLAB GmbH, Puchheim bei München')).toBe(true);
    expect(addressFitsPlace(['Birkensee 1', '71139 Ehningen'], '80313, München, Deutschland')).toBe(false);
    expect(addressFitsPlace(['Birkensee 1', '71139 Ehningen'], null)).toBe(true);
    expect(addressFromPlace('80313, München, Deutschland')).toEqual(['80313 München']);
    expect(addressFromPlace('Puchheim bei München')).toEqual([]);
  });
});
