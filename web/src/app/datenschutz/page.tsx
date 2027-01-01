import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage, { Field, Section } from '@/components/LegalPage';
import { LEGAL } from '@/lib/legal';
import { lettersPublic } from '@/lib/bewerben/config';

export const metadata: Metadata = {
  title: 'Datenschutzerklärung',
  description: 'Wie Stellen-Scan mit deinen Daten umgeht: Konto, Suchprofil, Stellenscan, KI, Mailversand und Zahlung.',
  alternates: { canonical: '/datenschutz' },
};

const TOC = [
  ['verantwortlicher', 'Verantwortlicher'],
  ['ueberblick', 'Überblick'],
  ['hosting', 'Hosting und Server-Logdateien'],
  ['konto', 'Konto und Anmeldung'],
  ['suchprofil', 'Suchprofil und Stellenscan'],
  ['ki', 'Einsatz von KI'],
  ['mail', 'E-Mails'],
  ['zahlung', 'Abo und Zahlung'],
  ['cookies', 'Cookies und lokale Speicherung'],
  ['quellen', 'Öffentliche Datenquellen und Firmenlogos'],
  ['kontakt', 'Kontakt, Kündigung und Widerruf'],
  ['empfaenger', 'Empfänger und Übermittlung in Drittländer'],
  ['dauer', 'Speicherdauer'],
  ['rechte', 'Deine Rechte'],
  ['sonstiges', 'Sonstiges'],
];

export default function DatenschutzPage() {
  return (
    <LegalPage
      title="Datenschutzerklärung"
      intro={<p>Wir verarbeiten nur die Daten, die wir brauchen, um für dich Karriereseiten zu prüfen und dir passende Stellen zu schicken. Wir setzen kein Tracking und keine Werbung ein und verkaufen keine Daten.</p>}
    >
      <nav aria-label="Inhalt" className="mt-10 rounded-lg border border-line bg-surface-muted p-6">
        <p className="text-sm font-semibold text-ink">Inhalt</p>
        <ol className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
          {TOC.map(([id, label], i) => (
            <li key={id}><a href={`#${id}`} className="text-ink-muted hover:text-ink">{i + 1}. {label}</a></li>
          ))}
        </ol>
      </nav>

      <Section id="verantwortlicher" title="1. Verantwortlicher">
        <p>Verantwortlich für die Verarbeitung personenbezogener Daten auf dieser Webseite und im Dienst Stellen-Scan ist:</p>
        <p>
          <strong><Field value={LEGAL.owner} label="Name bzw. Firmenname" /></strong>
          <br />
          <Field value={LEGAL.street} label="Straße und Hausnummer" />
          <br />
          <Field value={LEGAL.zip} label="PLZ" /> <Field value={LEGAL.city} label="Ort" />
          <br />
          E-Mail: {LEGAL.email ? <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a> : <Field value="" label="E-Mail-Adresse" />}
        </p>
        <p>Einen Datenschutzbeauftragten haben wir nicht benannt, weil wir dazu nicht verpflichtet sind. Für alle Fragen zum Datenschutz erreichst du uns unter der genannten Adresse.</p>
      </Section>

      <Section id="ueberblick" title="2. Überblick">
        <p>Wir verarbeiten:</p>
        <ul>
          <li><strong>Kontodaten:</strong> E-Mail-Adresse, Passwort (nur verschlüsselt als Hash), Zeitpunkte von Anmeldung und Bestätigung.</li>
          <li><strong>Suchprofil:</strong> gesuchte Rollen, Ort oder Postleitzahl, Umkreis, Branchen, verlangte Berufserfahrung, Wunschfirmen, Ausschlusswörter, Mailhäufigkeit.</li>
          <li><strong>Ergebnisse:</strong> deine Firmenliste mit Karriereseiten, gefundene Stellen und was du damit machst (gemerkt, ausgeblendet).</li>
          <li><strong>Abo-Daten:</strong> gewählter Plan, Status des Abos, Kundennummer beim Zahlungsdienstleister. Deine Kartendaten sehen wir nicht.</li>
          <li><strong>Technische Daten:</strong> IP-Adresse, Zeitpunkt und Art eines Seitenaufrufs, Browserangaben (Server-Logdateien).</li>
        </ul>
        <p>Wir verarbeiten keine besonderen Kategorien personenbezogener Daten (z. B. Gesundheitsdaten) und bitten dich, solche auch nicht in dein Suchprofil einzutragen.</p>
      </Section>

      <Section id="hosting" title="3. Hosting und Server-Logdateien">
        <p>
          Die Webseite läuft bei <strong>{LEGAL.hosting}</strong>. Der Dienst, der die Karriereseiten liest und Mails verschickt (Scan-Worker), läuft bei{' '}
          <strong><Field value={LEGAL.workerHosting} label="Anbieter des Servers für den Scan-Worker" /></strong>. Beide verarbeiten Daten in unserem Auftrag
          (Art. 28 DSGVO).
        </p>
        <p>
          Bei jedem Aufruf der Webseite werden technisch notwendige Daten verarbeitet und kurzzeitig in Logdateien gespeichert: IP-Adresse, Datum und Uhrzeit,
          aufgerufene Adresse, übertragene Datenmenge, Browser und Betriebssystem. Das brauchen wir, um die Seite auszuliefern, Fehler zu finden und Angriffe
          abzuwehren. Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren und stabilen Betrieb (Art. 6 Abs. 1 lit. f DSGVO). Die Logdateien
          werden in der Regel nach spätestens 30 Tagen gelöscht.
        </p>
      </Section>

      <Section id="konto" title="4. Konto und Anmeldung">
        <p>
          Für die Nutzung von Stellen-Scan brauchst du ein Konto. Wir speichern dafür deine E-Mail-Adresse und dein Passwort als Hash. Nach der Registrierung
          schicken wir dir eine Mail mit einem Bestätigungslink; ebenso, wenn du dein Passwort zurücksetzt. Rechtsgrundlage ist die Erfüllung des
          Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO).
        </p>
        <p>
          Konten, Suchprofile und Ergebnisse speichern wir in einer Datenbank von <strong>Supabase, Inc.</strong> Die Datenbank liegt in einem Rechenzentrum
          in Frankfurt am Main (Deutschland). Supabase ist unser Auftragsverarbeiter. Der Zugriff ist so eingerichtet, dass jede Person nur ihre eigenen Daten
          sehen und ändern kann.
        </p>
        <p>
          <strong>Anmeldung mit Google (freiwillig):</strong> Wenn du „Weiter mit Google“ wählst, leiten wir dich zu Google (Google Ireland Ltd., Irland;
          verbundene Unternehmen u. a. in den USA) weiter. Google bestätigt uns deine E-Mail-Adresse und übermittelt Name und Profilbild; ein Passwort speichern
          wir dann nicht. Google erfährt dabei, dass du dich bei Stellen-Scan anmeldest. Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6
          Abs. 1 lit. b DSGVO); die Anmeldung per E-Mail und Passwort bleibt jederzeit möglich. Für die Verarbeitung bei Google gilt die{' '}
          <a href="https://policies.google.com/privacy?hl=de" target="_blank" rel="noopener noreferrer">Datenschutzerklärung von Google</a>.
        </p>
        <p>
          <strong>Unterlagen (freiwillig):</strong> Unter „Konto“ kannst du einen Lebenslauf und bis zu drei Anschreiben hochladen. Wir speichern diese
          Dateien in einem nicht öffentlichen Speicher von Supabase in Frankfurt am Main; nur du kommst nach der Anmeldung an sie heran. Wir geben sie nicht an
          Arbeitgeber weiter.{' '}
          {lettersPublic()
            ? 'Nur wenn du bei einer Stelle auf „Mit KI bewerben“ klickst, übermitteln wir den Text deines Lebenslaufs und deiner Anschreiben zusammen mit der Stellenanzeige an OpenAI (siehe Abschnitt 6), damit ein Entwurf entsteht. Die erstellten Anschreiben speichern wir in deinem Konto, bis du sie oder dein Konto löschst.'
            : 'Wir werten sie derzeit nicht aus und geben sie nicht an OpenAI weiter. Sollten wir sie später für eine Funktion nutzen, etwa für Entwürfe von Anschreiben, beschreiben wir das vorher hier, und du entscheidest selbst, ob du die Funktion nutzt.'}{' '}
          Rechtsgrundlage ist die Erfüllung des
          Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO). Enthalten deine Unterlagen besondere Kategorien von Daten (etwa Angaben zur Gesundheit, Religion oder
          ein Foto, aus dem solche Angaben hervorgehen), verarbeiten wir sie aufgrund deiner ausdrücklichen Einwilligung, die du mit dem Hochladen erteilst
          (Art. 9 Abs. 2 lit. a DSGVO). Du kannst die Dateien jederzeit selbst löschen.
        </p>
        <p>
          <strong>Konto löschen:</strong> Du kannst dein Konto unter „Konto“ jederzeit selbst löschen. Dabei beenden wir ein laufendes Abo und löschen
          Suchprofil, Firmenliste, Ergebnisse und Unterlagen.
        </p>
      </Section>

      <Section id="suchprofil" title="5. Suchprofil und Stellenscan">
        <p>
          Mit deinem Suchprofil suchen wir Arbeitgeber in deiner Region, prüfen deren Karriereseiten und wählen passende Stellen aus. Dafür wandeln wir deinen
          Ort in Koordinaten um, gleichen Stellentitel mit deinen Rollen ab und speichern deine Firmenliste und die gefundenen Stellen in deinem Konto.
          Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO).
        </p>
        <p>
          Firmen, Karriereseiten und Stellenangebote selbst sind keine Daten über dich. Firmen, die wir einmal gefunden haben, nehmen wir in einen gemeinsamen
          Firmenkatalog auf, der allen Nutzern in derselben Region hilft. Dein Suchprofil und deine Firmenliste bleiben dabei privat.
        </p>
        <p>
          Die Auswahl der Stellen ist eine Empfehlung. Es findet keine automatisierte Entscheidung statt, die dir gegenüber rechtliche Wirkung entfaltet oder
          dich ähnlich erheblich beeinträchtigt (Art. 22 DSGVO). Im kostenlosen Startscan sind bis zu zehn passende Stellen und 15 automatisch
          gefundene Firmen sichtbar; weitere gefundene Ergebnisse können mit einem Abo freigeschaltet werden.
        </p>
      </Section>

      <Section id="ki" title="6. Einsatz von KI">
        <p>
          Für einige Schritte nutzen wir ein KI-Modell von <strong>OpenAI</strong> (OpenAI Ireland Ltd. und OpenAI, L.L.C., USA) über dessen Schnittstelle:
          Arbeitgeber einer Branche in deiner Region recherchieren, ähnliche Jobtitel zu deinen Rollen finden, Firmen und Stellen auf Passung prüfen,
          Stellenanzeigen lesen (Arbeitsort, verlangte Berufserfahrung, kurze Beschreibung) und fehlende Karriereseiten suchen. Dabei übermitteln wir die
          Inhalte deines Suchprofils (Rollen, Ort, Umkreis, Branchen, verlangte Berufserfahrung) sowie Firmennamen, Stellentitel und den öffentlichen Text der
          Stellenanzeigen.{' '}
          {lettersPublic() ? (
            <>
              Für „Mit KI bewerben“ kommen auf deinen Klick hin der Text deines Lebenslaufs und deiner Anschreiben hinzu; darin stehen in der Regel dein Name und
              deine Kontaktdaten. Für alle anderen Schritte übermitteln wir deinen Namen und deine E-Mail-Adresse nicht.
            </>
          ) : (
            <strong>Deinen Namen und deine E-Mail-Adresse übermitteln wir nicht.</strong>
          )}
        </p>
        <p>
          OpenAI verarbeitet diese Daten als unser Auftragsverarbeiter, nutzt sie nach eigenen Angaben nicht zum Training seiner Modelle und speichert sie zur
          Missbrauchserkennung höchstens 30 Tage. Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO). Zur Übermittlung in die
          USA siehe <a href="#empfaenger">Abschnitt 12</a>. Wechseln wir den KI-Anbieter, passen wir diesen Abschnitt vorher an.
        </p>
      </Section>

      <Section id="mail" title="7. E-Mails">
        <p>
          Ergebnisse deines Stellenscans und neue passende Stellen schicken wir dir per Mail. Für den Versand nutzen wir <strong>Resend</strong> (Resend, Inc.,
          USA) als Auftragsverarbeiter. Dabei werden deine E-Mail-Adresse, der Inhalt der Mail und technische Versanddaten (Zeitpunkt, Zustellstatus)
          verarbeitet. Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO). Wie oft du Mails bekommst, stellst du im Abo ein;
          eine Mail kommt nur, wenn es Neues gibt.
        </p>
        <p>
          Auch die Mails zur Anmeldung (Bestätigung, Passwort zurücksetzen) gehen über Resend; ausgelöst werden sie von unserem Datenbankanbieter Supabase.
          Nach Abschluss eines Abos schicken wir dir eine Vertragsbestätigung mit AGB und Widerrufsbelehrung (Art. 6 Abs. 1 lit. b und c DSGVO,
          § 312f BGB).
        </p>
        <p>Werbe-Newsletter verschicken wir nicht.</p>
      </Section>

      <Section id="zahlung" title="8. Abo und Zahlung">
        <p>
          Bezahlte Abos wickeln wir über <strong>Stripe</strong> (Stripe Payments Europe, Ltd., Irland) ab. Wenn du ein Abo abschließt, gibst du deine
          Zahlungsdaten direkt bei Stripe ein; wir erhalten sie nicht. Stripe teilt uns mit, welches Abo du hast, ob es aktiv ist und bis wann es läuft. Für
          Rechnungen und Zahlungen verarbeitet Stripe außerdem Name, E-Mail-Adresse und Rechnungsanschrift.
        </p>
        <p>
          Rechtsgrundlagen sind die Erfüllung des Vertrags (Art. 6 Abs. 1 lit. b DSGVO) und gesetzliche Pflichten, etwa zur Aufbewahrung von Rechnungen
          (Art. 6 Abs. 1 lit. c DSGVO). Stripe ist für die Zahlungsabwicklung und die Betrugsprävention teilweise selbst verantwortlich; Details stehen in der{' '}
          <a href="https://stripe.com/de/privacy" target="_blank" rel="noopener noreferrer">Datenschutzerklärung von Stripe</a>.
        </p>
      </Section>

      <Section id="cookies" title="9. Cookies und lokale Speicherung">
        <p>
          Wir setzen nur Cookies, die technisch nötig sind: Nach der Anmeldung speichert dein Browser ein Sitzungs-Cookie (Name beginnt mit <code>sb-</code>),
          damit du angemeldet bleibst. Ohne dieses Cookie funktioniert der Login nicht. Rechtsgrundlage ist § 25 Abs. 2 Nr. 2 TDDDG und Art. 6 Abs. 1 lit. b
          DSGVO. Das Cookie wird beim Abmelden gelöscht bzw. läuft nach einiger Zeit ab.
        </p>
        <p>
          Wir nutzen keine Analyse- oder Werbe-Cookies und kein Google Analytics. Für allgemeine Besuchsstatistiken verwenden wir Vercel Web Analytics
          (Vercel Inc., USA). Der Dienst erfasst aggregierte Angaben zu Seitenaufrufen, Herkunft, Gerät und Browser ohne Cookies; private Konto- und
          Authentifizierungsseiten sind von der Messung ausgeschlossen. Informationen zur Verarbeitung findest du in den{' '}
          <a href="https://vercel.com/docs/analytics/privacy-policy" target="_blank" rel="noopener noreferrer">Datenschutzhinweisen von Vercel</a>.
          Die Schriftart ist auf unserem Server gespeichert, beim Aufruf der Seite wird keine Verbindung zu Google Fonts hergestellt.
        </p>
        <p>Beim Bezahlen leiten wir dich zu Stripe weiter. Auf den Seiten von Stripe gelten dessen Cookie-Regeln.</p>
      </Section>

      <Section id="quellen" title="10. Öffentliche Datenquellen und Firmenlogos">
        <p>Um Firmen und Stellen zu finden, fragt unser Server öffentliche Quellen ab:</p>
        <ul>
          <li><strong>Jobbörse der Bundesagentur für Arbeit</strong> (offene Schnittstelle): Suche nach deinen Rollen in deinem Ort und Umkreis.</li>
          <li><strong>Nominatim / OpenStreetMap</strong> (OpenStreetMap Foundation, Vereinigtes Königreich): Umwandlung deines Orts bzw. deiner Postleitzahl und der Arbeitsorte aus den Stellenanzeigen in Koordinaten.</li>
          <li><strong>Karriereseiten und Bewerberportale</strong> der Firmen, die wir für dich prüfen.</li>
          <li><strong>GeoNames</strong> (geonames.org, Lizenz CC BY 4.0): Verzeichnis deutscher Orte und Postleitzahlen, das auf unserem Server liegt und mit dem wir Arbeitsorte in Koordinaten umrechnen. Dabei wird nichts an GeoNames übermittelt.</li>
        </ul>
        <p>
          Diese Abfragen stellt unser Server, nicht dein Browser. Übermittelt werden nur Suchbegriffe wie Rolle, Ort und Umkreis, nie dein Name oder deine
          E-Mail-Adresse.
        </p>
        <p>
          <strong>Exa (exa.ai):</strong> Für die zusätzliche Recherche nach Arbeitgeberseiten testen wir die Such-API von Exa zunächst nur mit einem
          eigenen Testkonto. Dabei werden Berufsbegriffe, Suchorte (keine genauen Koordinaten) und der Suchradius übermittelt, keine Konto-ID, keine Unterlagen
          oder Kontaktinformationen. Suchergebnisse werden vor der Anzeige durch unseren Stellenscanner geprüft. Vor einer Freigabe für weitere Nutzer prüfen
          wir den Datenschutzrahmen des Dienstes.
        </p>
        <p>
          Firmenlogos laden wir ebenfalls über unseren Server, entweder von der Webseite der Firma oder über den Favicon-Dienst von Google. Dabei wird nur die
          Adresse der Firmenwebseite übermittelt. Dein Browser lädt die Logos nur von unserem Server, sodass deine IP-Adresse nicht an diese Dienste geht.
        </p>
        <p>
          <strong>Kartenansicht:</strong> Wenn du im Dashboard die Karte öffnest, lädt dein Browser die Kartenbilder direkt von <strong>OpenFreeMap</strong>{' '}
          (openfreemap.org, Kartendaten von OpenStreetMap). Dabei erhält OpenFreeMap deine IP-Adresse und den gezeigten Kartenausschnitt, nicht aber deine
          Stellen oder dein Profil. Ohne Klick auf „Karte“ wird keine Verbindung aufgebaut. Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6
          Abs. 1 lit. b DSGVO), denn die Karte zeigst du auf eigenen Wunsch an.
        </p>
      </Section>

      <Section id="kontakt" title="11. Kontakt, Kündigung und Widerruf">
        <p>
          Wenn du uns per E-Mail oder über das <Link href="/kontakt">Kontaktformular</Link> schreibst, verarbeiten wir deinen Namen, deine Adresse und deine
          Nachricht, um dir zu antworten. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO, wenn es um deinen Vertrag geht, sonst unser berechtigtes Interesse an
          der Beantwortung von Anfragen (Art. 6 Abs. 1 lit. f DSGVO). Wir löschen die Nachrichten, wenn die Anfrage erledigt ist und keine Aufbewahrungspflicht
          besteht, spätestens nach zwei Jahren.
        </p>
        <p>
          Wenn du über <Link href="/kuendigen">Verträge hier kündigen</Link> kündigst, speichern wir die Angaben aus dem Formular (Name, E-Mail-Adresse, Art und
          Zeitpunkt der Kündigung, gegebenenfalls Grund und weitere Angaben) zusammen mit Datum und Uhrzeit des Eingangs. Wir brauchen sie, um die Kündigung
          umzusetzen, sie dir zu bestätigen und sie nachweisen zu können (Art. 6 Abs. 1 lit. b und c DSGVO, § 312k BGB). Die Bestätigung schicken wir über
          Resend an die angegebene Adresse. Die Daten bewahren wir bis zum Ablauf der Verjährungsfrist auf, in der Regel drei Jahre nach Ende des Jahres der
          Kündigung.
        </p>
        <p>
          Wenn du über <Link href="/widerrufen">Vertrag widerrufen</Link> widerrufst, gilt dasselbe: Wir speichern Name, E-Mail-Adresse, Vertrag,
          gegebenenfalls Bestelldatum sowie Datum und Uhrzeit des Eingangs, beenden das Abo, bestätigen dir den Eingang per Mail und bewahren die Angaben zum
          Nachweis bis zum Ablauf der Verjährungsfrist auf (Art. 6 Abs. 1 lit. b und c DSGVO, § 356a BGB).
        </p>
        <p>
          Zum Schutz vor Missbrauch speichern wir bei diesen Formularen zusätzlich einen verkürzten, nicht rückrechenbaren Wert deiner IP-Adresse (Hash) für
          höchstens 30 Tage (Art. 6 Abs. 1 lit. f DSGVO).
        </p>
      </Section>

      <Section id="creator" title="11a. Bewerbung für das Partnerprogramm">
        <p>
          Wenn du dich über das Formular auf der Seite <Link href="/creator">Partnerprogramm</Link> bewirbst, speichern wir deinen Namen, deine
          E-Mail-Adresse, die Plattformen und Profile, die du angibst, deine ungefähre Reichweite, die Themen deiner Videos, deinen Wunsch-Code, deine freiwillige Nachricht sowie Datum und Uhrzeit des Eingangs. Wir schauen uns dazu
          die öffentlichen Profile an, die du nennst. Die Bewerbung schicken wir zusätzlich per Mail an uns (Versand über Resend). Wir brauchen die Angaben,
          um deine Bewerbung zu prüfen und dir zu antworten (Art. 6 Abs. 1 lit. b DSGVO, Anbahnung einer Zusammenarbeit). Zum Schutz vor Missbrauch speichern
          wir außerdem einen verkürzten, nicht rückrechenbaren Wert deiner IP-Adresse (Art. 6 Abs. 1 lit. f DSGVO). Kommt keine Zusammenarbeit zustande,
          löschen wir die Bewerbung spätestens sechs Monate nach der Absage.
        </p>
      </Section>

      <Section id="empfaenger" title="12. Empfänger und Übermittlung in Drittländer">
        <p>Deine Daten erhalten nur die oben genannten Dienstleister, soweit sie sie für ihre Aufgabe brauchen:</p>
        <ul>
          <li>Hosting der Webseite: {LEGAL.hosting}</li>
          <li>Server des Scan-Workers: <Field value={LEGAL.workerHosting} label="Anbieter" /></li>
          <li>Datenbank und Anmeldung: Supabase, Inc. (Speicherort Frankfurt am Main)</li>
          <li>Anmeldung mit Google (nur wenn du sie wählst): Google Ireland Ltd. (Irland)</li>
          <li>KI: OpenAI Ireland Ltd. / OpenAI, L.L.C. (USA)</li>
          <li>Mailversand: Resend, Inc. (USA; Versand über Server in Irland)</li>
          <li>Kartenbilder (nur beim Öffnen der Karte): OpenFreeMap</li>
          <li>Zahlung: Stripe Payments Europe, Ltd. (Irland) und verbundene Unternehmen von Stripe (u. a. USA)</li>
        </ul>
        <p>
          Einige dieser Anbieter sitzen in den USA oder greifen von dort auf Daten zu. Für die USA gilt der Angemessenheitsbeschluss der EU-Kommission zum
          EU-US Data Privacy Framework für Unternehmen, die danach zertifiziert sind. Wo das nicht der Fall ist, haben wir mit den Anbietern die
          Standardvertragsklauseln der EU-Kommission vereinbart (Art. 46 Abs. 2 lit. c DSGVO). Für das Vereinigte Königreich besteht ein
          Angemessenheitsbeschluss.
        </p>
        <p>Eine Weitergabe an andere Dritte, etwa an Arbeitgeber oder zu Werbezwecken, findet nicht statt.</p>
      </Section>

      <Section id="dauer" title="13. Speicherdauer">
        <ul>
          <li><strong>Konto, Suchprofil und Ergebnisse:</strong> solange dein Konto besteht. Wenn du dein Konto löschst, löschen wir diese Daten innerhalb von 30 Tagen.</li>
          <li><strong>Lebenslauf und Anschreiben:</strong> bis du sie löschst, spätestens mit der Löschung deines Kontos.</li>
          <li><strong>Abo- und Rechnungsdaten:</strong> so lange, wie es gesetzliche Aufbewahrungspflichten verlangen (je nach Unterlage bis zu zehn Jahre nach Ende des Kalenderjahres).</li>
          <li><strong>Server-Logdateien:</strong> in der Regel höchstens 30 Tage.</li>
          <li><strong>Kontaktanfragen:</strong> bis die Anfrage erledigt ist, höchstens zwei Jahre. <strong>Kündigungen und Widerrufe:</strong> drei Jahre nach Ende des Jahres des Eingangs.</li>
          <li><strong>Bewerbungen für das Partnerprogramm:</strong> ohne Zusammenarbeit spätestens sechs Monate nach der Absage.</li>
          <li><strong>Daten bei OpenAI:</strong> höchstens 30 Tage zur Missbrauchserkennung.</li>
        </ul>
      </Section>

      <Section id="rechte" title="14. Deine Rechte">
        <p>Du hast jederzeit das Recht</p>
        <ul>
          <li>auf <strong>Auskunft</strong> über deine bei uns gespeicherten Daten (Art. 15 DSGVO),</li>
          <li>auf <strong>Berichtigung</strong> falscher Daten (Art. 16 DSGVO),</li>
          <li>auf <strong>Löschung</strong> (Art. 17 DSGVO) und <strong>Einschränkung</strong> der Verarbeitung (Art. 18 DSGVO),</li>
          <li>auf <strong>Datenübertragbarkeit</strong>, also deine Daten in einem gängigen Format zu bekommen (Art. 20 DSGVO),</li>
          <li>eine erteilte <strong>Einwilligung zu widerrufen</strong>, mit Wirkung für die Zukunft (Art. 7 Abs. 3 DSGVO).</li>
        </ul>
        <p className="rounded-lg border border-line bg-surface-muted p-5">
          <strong>Widerspruchsrecht (Art. 21 DSGVO):</strong> Soweit wir Daten auf Grundlage unseres berechtigten Interesses verarbeiten (Art. 6 Abs. 1 lit. f
          DSGVO), kannst du dieser Verarbeitung aus Gründen, die sich aus deiner besonderen Situation ergeben, jederzeit widersprechen.
        </p>
        <p>
          Schreib uns dafür einfach eine Mail{LEGAL.email ? <> an <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a></> : null}. Dein Suchprofil kannst du jederzeit
          selbst im <Link href="/dashboard/profil">Dashboard</Link> ändern.
        </p>
        <p>
          Du hast außerdem das Recht, dich bei einer Datenschutz-Aufsichtsbehörde zu beschweren (Art. 77 DSGVO), etwa bei der Behörde an deinem Wohnort oder bei
          der für uns zuständigen Behörde: <a href={LEGAL.authority.url} target="_blank" rel="noopener noreferrer">{LEGAL.authority.name}</a>.
        </p>
      </Section>

      <Section id="sonstiges" title="15. Sonstiges">
        <p>
          Die Angabe deiner Daten ist freiwillig. Ohne E-Mail-Adresse und Suchprofil können wir den Dienst aber nicht erbringen. Die Verbindung zu dieser
          Webseite ist verschlüsselt (HTTPS).
        </p>
        <p>
          Wir passen diese Datenschutzerklärung an, wenn sich der Dienst oder die Rechtslage ändert. Es gilt die jeweils hier veröffentlichte Fassung.
        </p>
      </Section>
    </LegalPage>
  );
}
