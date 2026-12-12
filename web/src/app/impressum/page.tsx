import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage, { Field, Section } from '@/components/LegalPage';
import { LEGAL } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Impressum',
  description: 'Anbieterkennzeichnung von Stellen-Scan nach § 5 DDG.',
  alternates: { canonical: '/impressum' },
};

export default function ImpressumPage() {
  return (
    <LegalPage title="Impressum">
      <Section title="Angaben gemäß § 5 DDG">
        <p>
          <strong><Field value={LEGAL.owner} label="Name bzw. Firmenname" /></strong>
          {LEGAL.tradeName && <><br />{LEGAL.tradeName}</>}
          {LEGAL.representative && <><br />{LEGAL.representative}</>}
          <br />
          <Field value={LEGAL.street} label="Straße und Hausnummer" />
          <br />
          <Field value={LEGAL.zip} label="PLZ" /> <Field value={LEGAL.city} label="Ort" />
          <br />
          Deutschland
        </p>
      </Section>

      <Section title="Kontakt">
        <p>
          E-Mail: {LEGAL.email ? <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a> : <Field value="" label="E-Mail-Adresse" />}
          <br />
          Kontaktformular: <Link href="/kontakt">stellen-scan.site/kontakt</Link>
          {LEGAL.phone && <><br />Telefon: {LEGAL.phone}</>}
        </p>
      </Section>

      {LEGAL.register && (
        <Section title="Registereintrag">
          <p>{LEGAL.register}</p>
        </Section>
      )}

      {LEGAL.vatId && (
        <Section title="Umsatzsteuer-ID">
          <p>Umsatzsteuer-Identifikationsnummer gemäß § 27a Umsatzsteuergesetz: {LEGAL.vatId}</p>
        </Section>
      )}

      <Section title="Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV">
        <p>
          {LEGAL.contentResponsible || (
            <>
              <Field value={LEGAL.owner} label="Name" />, <Field value={LEGAL.street} label="Straße" />,{' '}
              <Field value={LEGAL.zip} label="PLZ" /> <Field value={LEGAL.city} label="Ort" />
            </>
          )}
        </p>
      </Section>

      <Section title="Verbraucherstreitbeilegung">
        <p>
          Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle
          teilzunehmen. Bei Fragen oder Problemen schreib uns einfach, wir finden eine Lösung.
        </p>
      </Section>

      <Section title="Haftung für Inhalte und Links">
        <p>
          Stellen-Scan zeigt Stellenangebote, die auf den Karriereseiten anderer Unternehmen veröffentlicht sind, und
          verlinkt auf diese Seiten. Für Inhalt, Richtigkeit und Aktualität der Angebote sind die jeweiligen Unternehmen
          verantwortlich. Wir prüfen die verlinkten Seiten nicht laufend auf Rechtsverstöße; werden uns solche bekannt,
          entfernen wir den Link umgehend.
        </p>
        <p>
          Firmennamen und Firmenlogos dienen nur dazu, das jeweilige Unternehmen zu erkennen. Sie gehören den jeweiligen
          Inhabern.
        </p>
      </Section>

      <Section title="Urheberrecht">
        <p>
          Texte, Gestaltung und Software dieser Webseite sind urheberrechtlich geschützt. Eine Vervielfältigung oder
          Verwendung außerhalb der Grenzen des Urheberrechts braucht unsere vorherige Zustimmung.
        </p>
      </Section>
    </LegalPage>
  );
}
