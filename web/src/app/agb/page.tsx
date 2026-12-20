import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage, { Field, Gap, Section } from '@/components/LegalPage';
import { LEGAL, VAT_NOTE } from '@/lib/legal';
import { PLANS, FREE_TRIAL_LETTERS } from '@/lib/plans';
import { lettersPublic } from '@/lib/bewerben/config';

export const metadata: Metadata = {
  title: 'AGB und Widerrufsbelehrung',
  description: 'Allgemeine Geschäftsbedingungen, Widerrufsbelehrung und Muster-Widerrufsformular von Stellen-Scan.',
  alternates: { canonical: '/agb' },
};

const TOC = [
  ['geltung', 'Geltungsbereich und Anbieter'],
  ['leistung', 'Leistungen'],
  ['konto', 'Konto'],
  ['vertrag', 'Vertragsschluss'],
  ['preise', 'Preise und Zahlung'],
  ['laufzeit', 'Laufzeit und Kündigung'],
  ['pflichten', 'Pflichten der Nutzer'],
  ['verfuegbarkeit', 'Verfügbarkeit'],
  ['haftung', 'Haftung'],
  ['aenderungen', 'Änderungen'],
  ['schluss', 'Schlussbestimmungen'],
  ['widerruf', 'Widerrufsbelehrung'],
  ['formular', 'Muster-Widerrufsformular'],
];

function Address() {
  return (
    <>
      <Field value={LEGAL.owner} label="Name" />
      {LEGAL.tradeName && <>, {LEGAL.tradeName}</>}, <Field value={LEGAL.street} label="Straße" />, <Field value={LEGAL.zip} label="PLZ" />{' '}
      <Field value={LEGAL.city} label="Ort" />, E-Mail: <Field value={LEGAL.email} label="E-Mail" />
    </>
  );
}

export default function AgbPage() {
  return (
    <LegalPage title="AGB und Widerrufsbelehrung" intro={<p>Die wichtigsten Punkte kurz: Der Startscan ist kostenlos. Das Abo kostet einen festen Betrag pro Monat. „Monatlich“ ist jederzeit zum Monatsende kündbar, „3 Monate“ nach den ersten drei Monaten, auch online über <Link href="/kuendigen" className="font-medium text-ink underline underline-offset-4">Verträge hier kündigen</Link>.</p>}>
      <nav aria-label="Inhalt" className="mt-10 rounded-lg border border-line bg-surface-muted p-6">
        <p className="text-sm font-semibold text-ink">Inhalt</p>
        <ol className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
          {TOC.map(([id, label], i) => (
            <li key={id}><a href={`#${id}`} className="text-ink-muted hover:text-ink">{i < 11 ? `§ ${i + 1} ` : ''}{label}</a></li>
          ))}
        </ol>
      </nav>

      <Section id="geltung" title="§ 1 Geltungsbereich und Anbieter">
        <p>
          Diese Allgemeinen Geschäftsbedingungen gelten für alle Verträge über die Nutzung von Stellen-Scan unter stellen-scan.site. Anbieter ist <Address />{' '}
          (im Folgenden „wir“). Abweichende Bedingungen der Nutzer gelten nicht.
        </p>
        <p>Unser Angebot richtet sich an Verbraucher und Unternehmer. Vertragssprache ist Deutsch.</p>
      </Section>

      <Section id="leistung" title="§ 2 Leistungen">
        <p>
          Stellen-Scan sucht anhand des Suchprofils (Rollen, Ort, Umkreis und weitere Angaben) Arbeitgeber in der Region und liest deren öffentlich
          zugängliche Karriereseiten sowie öffentliche Stellenbörsen aus. Passende Stellen werden im Dashboard angezeigt und per E-Mail gemeldet.
        </p>
        <ul>
          <li><strong>Startscan:</strong> Nach der Registrierung führen wir einmalig und kostenlos einen Scan durch. Ohne Abo zeigen wir dir davon die ersten 10 passenden Stellen und 15 Firmen im Dashboard, mit Abo alle.</li>
          <li><strong>Kostenlos:</strong> Danach prüfen wir die Firmen einmal pro Woche und schicken dir freitags die drei besten neuen passenden Stellen per E-Mail; weitere neue Stellen siehst du mit Abo. Dafür ist kein Abo nötig. Du kannst die Mails jederzeit abbestellen, über den Link in jeder Mail oder im Dashboard unter „Abo“.</li>
          <li><strong>Abo:</strong> Wir prüfen die Karriereseiten der ausgewählten Firmen häufiger, im gewählten Rhythmus (täglich, zweimal oder einmal pro Woche), zeigen alle Stellen und Firmen und schicken alle neuen passenden Stellen per E-Mail. Ist nichts Neues dabei, verschicken wir keine Mail.</li>
          {lettersPublic() && (
            <li>
              <strong>KI-Anschreiben:</strong> Im Abo kannst du zu einer gefundenen Stelle mit „Mit KI bewerben“ den Entwurf eines Anschreibens erstellen
              lassen, im Layout deines hochgeladenen Anschreibens, als Word-Datei. Je Kalendermonat sind{' '}
              {PLANS.filter((p) => p.letters > 0).map((p) => `im Abo „${p.name}“ ${p.letters}`).join(' und ')} Anschreiben enthalten; nicht genutzte
              Anschreiben verfallen am Monatsende. Ohne Abo kannst du {FREE_TRIAL_LETTERS === 1 ? 'ein Anschreiben' : `${FREE_TRIAL_LETTERS} Anschreiben`} einmalig kostenlos ausprobieren.
            </li>
          )}
        </ul>
        {lettersPublic() && (
          <p>
            Die Anschreiben entstehen automatisch mithilfe von KI aus deinem Lebenslauf, deinen hochgeladenen Anschreiben und dem Text der Stellenanzeige.
            Sie sind Entwürfe und können Fehler enthalten. Bitte prüfe jeden Entwurf vor dem Versand, besonders Angaben zu deiner Person, zur Firma, zur
            Anschrift und zur Anrede, und passe ihn bei Bedarf an. Für den Inhalt deiner Bewerbung bist du selbst verantwortlich. Lade nur Unterlagen hoch,
            die du verwenden darfst. Wir schulden keinen bestimmten Wortlaut und keinen Bewerbungserfolg.
          </p>
        )}
        <p>
          Wir bemühen uns um vollständige und passende Ergebnisse, schulden aber keinen bestimmten Erfolg: Wir können nicht garantieren, dass jede offene
          Stelle gefunden wird, dass Angaben der Arbeitgeber richtig und aktuell sind oder dass eine Bewerbung erfolgreich ist. Die Einordnung von Stellen
          erfolgt teilweise automatisch mithilfe von KI und kann im Einzelfall danebenliegen. Wir vermitteln keine Arbeitsverhältnisse und sind nicht
          Vertragspartner von Arbeitgebern.
        </p>
      </Section>

      <Section id="konto" title="§ 3 Konto">
        <p>
          Für die Nutzung ist ein Konto mit gültiger E-Mail-Adresse nötig. Die Zugangsdaten sind geheim zu halten. Ein Konto ist persönlich und nicht
          übertragbar. Du kannst dein Konto jederzeit unter „Konto“ löschen; ein laufendes Abo endet damit ebenfalls.
        </p>
      </Section>

      <Section id="vertrag" title="§ 4 Vertragsschluss">
        <p>
          Mit der Registrierung kommt ein kostenloser Nutzungsvertrag über den Startscan und das Dashboard zustande. Das Abo schließt du im Bereich „Abo“ ab:
          Du wählst ein Abo, siehst Preis, Laufzeit und Kündigungsmöglichkeit, bestätigst den Hinweis zum Widerrufsrecht und klickst auf
          „Zahlungspflichtig abonnieren“. Bis zu diesem Klick kannst du deine Auswahl jederzeit ändern oder abbrechen. Mit dem Klick gibst du ein
          verbindliches Angebot ab. Anschließend leiten wir dich zu unserem Zahlungsdienst Stripe weiter, wo du deine Zahlungsart hinterlegst. Der Vertrag
          kommt zustande, sobald die Zahlung bestätigt ist; brichst du bei Stripe ab, kommt kein Vertrag zustande.
        </p>
        <p>
          Nach Vertragsschluss schicken wir dir eine Bestätigung mit diesen AGB und der Widerrufsbelehrung per E-Mail. Diese AGB kannst du außerdem jederzeit
          hier abrufen, drucken oder speichern.
        </p>
      </Section>

      <Section id="preise" title="§ 5 Preise und Zahlung">
        <ul>
          {PLANS.map((p) => (
            <li key={p.key}><strong>{p.name}</strong>: {p.price} pro Monat. {p.term}</li>
          ))}
        </ul>
        <p>{VAT_NOTE || <Gap>Hinweis zur Umsatzsteuer: Kleinunternehmer nach § 19 UStG oder inklusive Umsatzsteuer</Gap>}</p>
        <p>
          Der Preis wird monatlich im Voraus über Stripe abgerechnet, zuerst bei Abschluss und danach jeweils zum Beginn eines neuen Monats. Du kannst die
          Zahlungsarten nutzen, die Stripe im Bestellvorgang anbietet. Rechnungen findest du im Kundenportal unter „Abo“.
        </p>
        <p>
          Du kannst zwischen den Abos wechseln. Der Preisunterschied für den Rest des Monats wird anteilig berechnet und mit der nächsten Monatsrechnung verrechnet. Wechselst du zu „3 Monate“, beginnt dessen Mindestlaufzeit von drei Monaten mit dem Wechsel. Wie oft wir dir Mails schicken (täglich, zweimal oder einmal pro Woche), stellst du im Bereich „Abo“ selbst ein; das ändert den Preis nicht.
        </p>
      </Section>

      <Section id="laufzeit" title="§ 6 Laufzeit und Kündigung">
        <p>
          Das Abo „Monatlich“ läuft jeweils einen Monat und verlängert sich automatisch um einen weiteren Monat, wenn es nicht gekündigt wird. Du kannst jederzeit zum Ende des laufenden Monats kündigen, ohne Frist. Das Abo „3 Monate“ hat eine Mindestlaufzeit von drei Monaten ab Abschluss; eine Kündigung wird frühestens zum Ende dieser drei Monate wirksam. Danach verlängert es sich jeweils um einen Monat und ist jederzeit zum Ende des laufenden Monats kündbar. Bis zum Ende bleibt der Dienst nutzbar; bereits gezahlte Beträge für den laufenden Monat werden nicht anteilig erstattet. Das gesetzliche Widerrufsrecht bleibt davon unberührt.
        </p>
        <p>Kündigen kannst du</p>
        <ul>
          <li>online über <Link href="/kuendigen">Verträge hier kündigen</Link> (auch ohne Anmeldung),</li>
          <li>im Dashboard unter „Abo“ über das Kundenportal oder</li>
          <li>per E-Mail an <Field value={LEGAL.email} label="E-Mail" />.</li>
        </ul>
        <p>
          Das Recht beider Seiten zur außerordentlichen Kündigung aus wichtigem Grund bleibt unberührt. Ein wichtiger Grund für uns liegt insbesondere vor, wenn
          der Dienst missbräuchlich genutzt wird (§ 7) oder du mit der Zahlung von zwei Monatsbeiträgen in Verzug bist.
        </p>
      </Section>

      <Section id="pflichten" title="§ 7 Pflichten der Nutzer">
        <p>Bitte mach im Suchprofil nur zutreffende Angaben. Nicht erlaubt ist insbesondere,</p>
        <ul>
          <li>den Dienst automatisiert abzufragen, die Ergebnisse systematisch auszulesen oder weiterzuverkaufen,</li>
          <li>den Zugang mit anderen zu teilen oder mehrere Konten anzulegen, um Begrenzungen zu umgehen,</li>
          <li>als eigene Firma Seiten einzutragen, deren Abruf rechtswidrig wäre oder Dritte schädigen könnte.</li>
        </ul>
      </Section>

      <Section id="verfuegbarkeit" title="§ 8 Verfügbarkeit">
        <p>
          Wir halten den Dienst so gut wie möglich erreichbar, können aber keine ständige Verfügbarkeit zusagen. Wartungen, Störungen bei Dienstleistern und
          Änderungen an den Karriereseiten der Arbeitgeber können dazu führen, dass ein Lauf ausfällt, sich verschiebt oder einzelne Seiten zeitweise nicht
          gelesen werden können. Fällt ein Lauf aus, holen wir ihn nach Möglichkeit nach.
        </p>
      </Section>

      <Section id="haftung" title="§ 9 Gewährleistung und Haftung">
        <p>Es gelten die gesetzlichen Rechte bei Mängeln, für digitale Produkte die §§ 327 ff. BGB.</p>
        <p>
          Wir haften unbeschränkt bei Vorsatz und grober Fahrlässigkeit, bei der Verletzung von Leben, Körper oder Gesundheit, nach dem Produkthaftungsgesetz
          und soweit wir eine Garantie übernommen haben.
        </p>
        <p>
          Bei leichter Fahrlässigkeit haften wir nur für die Verletzung wesentlicher Vertragspflichten, also solcher Pflichten, deren Erfüllung die
          ordnungsgemäße Durchführung des Vertrags erst ermöglicht und auf deren Einhaltung du regelmäßig vertrauen darfst. In diesem Fall ist die Haftung
          auf den vorhersehbaren, vertragstypischen Schaden begrenzt. Im Übrigen ist die Haftung bei leichter Fahrlässigkeit ausgeschlossen.
        </p>
        <p>Für Inhalte der Stellenanzeigen und der verlinkten Seiten von Arbeitgebern sind diese selbst verantwortlich.</p>
      </Section>

      <Section id="aenderungen" title="§ 10 Änderungen">
        <p>
          Wir können den Dienst weiterentwickeln, solange der vereinbarte Kern der Leistung erhalten bleibt. Änderungen dieser AGB oder der Preise eines
          laufenden Abos teilen wir mindestens sechs Wochen vorher per E-Mail mit. Sie gelten nur, wenn du ausdrücklich zustimmst. Stimmst du nicht zu, läuft
          das Abo zu den bisherigen Bedingungen weiter; beide Seiten können es dann zum Monatsende kündigen.
        </p>
      </Section>

      <Section id="schluss" title="§ 11 Schlussbestimmungen">
        <p>
          Es gilt das Recht der Bundesrepublik Deutschland unter Ausschluss des UN-Kaufrechts. Bist du Verbraucher, gilt diese Rechtswahl nur, soweit dir
          dadurch nicht der Schutz zwingender Vorschriften des Staates entzogen wird, in dem du deinen gewöhnlichen Aufenthalt hast.
        </p>
        <p>
          Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen. Datenschutz:
          siehe <Link href="/datenschutz">Datenschutzerklärung</Link>.
        </p>
        <p>Sollte eine Bestimmung dieser AGB unwirksam sein, bleiben die übrigen Bestimmungen wirksam.</p>
      </Section>

      <Section id="widerruf" title="Widerrufsbelehrung">
        <p className="text-sm">Für Verbraucher gilt das folgende Widerrufsrecht. Die Belehrung folgt dem gesetzlichen Muster und ist daher in der Sie-Form gehalten.</p>
        <h3>Widerrufsrecht</h3>
        <p>Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.</p>
        <p>Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsabschlusses.</p>
        <p>
          Um Ihr Widerrufsrecht auszuüben, müssen Sie uns (<Address />) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder
          E-Mail) über Ihren Entschluss, diesen Vertrag zu widerrufen, informieren. Sie können dafür das beigefügte Muster-Widerrufsformular verwenden, das
          jedoch nicht vorgeschrieben ist. Sie können den Widerruf auch über die Widerrufsfunktion auf unserer Webseite erklären:{' '}
          <Link href="/widerrufen">stellen-scan.site/widerrufen</Link> (Schaltfläche „Widerruf bestätigen“).
        </p>
        <p>Zur Wahrung der Widerrufsfrist reicht es aus, dass Sie die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absenden.</p>
        <h3>Folgen des Widerrufs</h3>
        <p>
          Wenn Sie diesen Vertrag widerrufen, haben wir Ihnen alle Zahlungen, die wir von Ihnen erhalten haben, unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über Ihren Widerruf dieses
          Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das Sie bei der ursprünglichen Transaktion eingesetzt
          haben, es sei denn, mit Ihnen wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden Ihnen wegen dieser Rückzahlung Entgelte berechnet.
        </p>
        <p>
          Haben Sie verlangt, dass die Dienstleistungen während der Widerrufsfrist beginnen sollen, so haben Sie uns einen angemessenen Betrag zu zahlen, der
          dem Anteil der bis zu dem Zeitpunkt, zu dem Sie uns von der Ausübung des Widerrufsrechts hinsichtlich dieses Vertrags unterrichten, bereits
          erbrachten Dienstleistungen im Vergleich zum Gesamtumfang der im Vertrag vorgesehenen Dienstleistungen entspricht.
        </p>
        <p className="text-sm">Ende der Widerrufsbelehrung</p>
      </Section>

      <Section id="formular" title="Muster-Widerrufsformular">
        <p className="text-sm">(Wenn Sie den Vertrag widerrufen wollen, dann füllen Sie bitte dieses Formular aus und senden Sie es zurück.)</p>
        <div className="rounded-lg border border-line p-5">
          <p>An <Address /></p>
          <p>
            Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über den Kauf der folgenden Waren (*)/die Erbringung der folgenden
            Dienstleistung (*)
          </p>
          <p>Bestellt am (*)/erhalten am (*)</p>
          <p>Name des/der Verbraucher(s)</p>
          <p>Anschrift des/der Verbraucher(s)</p>
          <p>Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier)</p>
          <p>Datum</p>
          <p className="text-sm">(*) Unzutreffendes streichen.</p>
        </div>
      </Section>
    </LegalPage>
  );
}
