/** Grunddaten der Webseite für Metadaten, Sitemap und strukturierte Daten. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://stellen-scan.de').replace(/\/$/, '');
export const SITE_NAME = 'Stellen-Scan';
export const SITE_TITLE = 'Stellen-Scan – Firmen und Stellen in deiner Nähe finden';
export const SITE_DESCRIPTION =
  'Stellen-Scan findet die Firmen in deiner Nähe, die Leute wie dich einstellen, auch kleine und mittlere, und schickt dir neue Stellen. Startscan kostenlos.';
