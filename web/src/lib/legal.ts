/**
 * Angaben zum Anbieter für Impressum und Datenschutzerklärung. Hier einmal ausfüllen.
 * Leere Felder erscheinen auf den Seiten als gelb markierte Lücke, damit nichts vergessen wird.
 */
export const LEGAL = {
  /** Vor- und Nachname, bei einer Gesellschaft der Firmenname, z. B. "Max Mustermann" oder "Stellen-Scan UG (haftungsbeschränkt)" */
  owner: '',
  /** Nur bei Gesellschaften: vertretungsberechtigte Person(en), z. B. "Geschäftsführer: Max Mustermann" */
  representative: '',
  street: '',
  zip: '',
  city: '',
  email: '',
  /** Zweiter schneller Kontaktweg neben der E-Mail (§ 5 DDG), meist Telefon */
  phone: '',
  /** Nur wenn eingetragen, z. B. "Amtsgericht München, HRB 123456" */
  register: '',
  /** Nur wenn vorhanden: Umsatzsteuer-Identifikationsnummer nach § 27a UStG */
  vatId: '',
  /** Verantwortlich für redaktionelle Inhalte (§ 18 Abs. 2 MStV): Name und Anschrift; leer = Anbieter */
  contentResponsible: '',
  /** Wo die Webseite läuft (Datenschutzerklärung) */
  hosting: 'Vercel Inc. (USA)',
  /** Wo der Scan-Worker läuft (Server, der die Karriereseiten liest), z. B. "Hetzner Online GmbH (Deutschland)" */
  workerHosting: '',
  /** Zuständige Datenschutz-Aufsicht am Sitz des Anbieters (für private Anbieter in Bayern: BayLDA) */
  authority: { name: 'Bayerisches Landesamt für Datenschutzaufsicht (BayLDA)', url: 'https://www.lda.bayern.de' },
  /** Stand der Texte */
  updated: 'Dezember 2026',
};

export const LEGAL_MISSING = [
  ['owner', 'Name bzw. Firmenname'],
  ['street', 'Straße und Hausnummer'],
  ['zip', 'Postleitzahl'],
  ['city', 'Ort'],
  ['email', 'E-Mail-Adresse'],
  ['phone', 'Telefonnummer'],
  ['workerHosting', 'Server des Scan-Workers'],
].filter(([key]) => !LEGAL[key as keyof typeof LEGAL]).map(([, label]) => label);
