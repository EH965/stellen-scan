/** Grunddaten der Webseite für Metadaten, Sitemap und strukturierte Daten. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://stellen-scan.de').replace(/\/$/, '');
export const SITE_NAME = 'Stellen-Scan';
export const SITE_TITLE = 'Stellen-Scan – Neue Stellen direkt von Karriereseiten per Mail';
export const SITE_DESCRIPTION =
  'Stellen-Scan prüft die Karriereseiten der Arbeitgeber in deiner Region und schickt dir neue passende Stellen per Mail, oft bevor sie in Jobportalen stehen. Startscan kostenlos.';
