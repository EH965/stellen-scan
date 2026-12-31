/**
 * Angaben zum Anbieter für Impressum, Datenschutzerklärung und AGB. Hier einmal ausfüllen.
 * Leere Pflichtfelder erscheinen auf den Seiten als gelb markierte Lücke, damit nichts vergessen wird.
 */
export const LEGAL = {
  /** Vor- und Nachname (Einzelunternehmen) bzw. Firmenname einer Gesellschaft */
  owner: 'Emilien Hoffmann',
  /** Geschäftsbezeichnung neben dem Namen (Einzelunternehmen), z. B. der Name des Dienstes */
  tradeName: 'Stellen-Scan',
  /** Nur bei Gesellschaften: vertretungsberechtigte Person(en), z. B. "Geschäftsführer: Max Mustermann" */
  representative: '',
  street: 'Max-Löw-Str. 13',
  zip: '85579',
  city: 'Neubiberg',
  /** Öffentliche Adresse, dieselbe wie der Absender der Mails; Hinweise an den Betreiber: OPERATOR_EMAIL (mail.ts) */
  email: 'info@stellen-scan.site',
  /** Telefon ist freiwillig; der zweite schnelle Kontaktweg neben der E-Mail (§ 5 DDG) ist das Kontaktformular */
  phone: '',
  /** Nur wenn eingetragen, z. B. "Amtsgericht München, HRB 123456" (Einzelunternehmen ohne Eintragung: leer) */
  register: '',
  /** Nur wenn vorhanden: Umsatzsteuer-Identifikationsnummer nach § 27a UStG */
  vatId: '',
  /**
   * Umsatzsteuer: true = Kleinunternehmer nach § 19 UStG (Preise ohne Umsatzsteuer),
   * false = Preise enthalten 19 % Umsatzsteuer, null = noch nicht entschieden (wird als Lücke markiert)
   */
  smallBusiness: true as boolean | null,
  /** Verantwortlich für redaktionelle Inhalte (§ 18 Abs. 2 MStV): Name und Anschrift; leer = Anbieter */
  contentResponsible: '',
  /** Wo die Webseite läuft (Datenschutzerklärung) */
  hosting: 'Vercel Inc. (USA)',
  /** Wo der Scan-Worker läuft (Server, der die Karriereseiten liest und die Mails verschickt) */
  workerHosting: 'GitHub, Inc. (USA), über den Dienst GitHub Actions',
  /** Zuständige Datenschutz-Aufsicht am Sitz des Anbieters (für private Anbieter in Bayern: BayLDA) */
  authority: { name: 'Bayerisches Landesamt für Datenschutzaufsicht (BayLDA)', url: 'https://www.lda.bayern.de' },
  /** Stand der Texte */
  updated: 'Dezember 2026',
};

/** Preise sind inklusive bzw. ohne Umsatzsteuer, je nach Steuerstatus. */
export const VAT_NOTE =
  LEGAL.smallBusiness === true
    ? 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.'
    : LEGAL.smallBusiness === false
      ? 'Alle Preise enthalten die gesetzliche Umsatzsteuer.'
      : '';

export const LEGAL_MISSING = [
  ['owner', 'Name bzw. Firmenname'],
  ['street', 'Straße und Hausnummer'],
  ['zip', 'Postleitzahl'],
  ['city', 'Ort'],
  ['email', 'E-Mail-Adresse'],
  ['workerHosting', 'Server des Scan-Workers'],
]
  .filter(([key]) => !LEGAL[key as keyof typeof LEGAL])
  .map(([, label]) => label)
  .concat(LEGAL.smallBusiness === null ? ['Umsatzsteuer (Kleinunternehmer ja oder nein)'] : []);
