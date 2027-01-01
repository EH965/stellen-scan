import { LEGAL, VAT_NOTE } from '@/lib/legal';
import { PLANS, type Plan } from '@/lib/plans';

/**
 * AGB und Widerrufsbelehrung als reiner Text für die Vertragsbestätigung per Mail (§ 312f Abs. 2 BGB: Vertragsinhalt
 * auf einem dauerhaften Datenträger). Inhaltlich gleich mit src/app/agb/page.tsx: Wer dort etwas ändert, ändert es hier mit.
 */

const address = () =>
  `${LEGAL.owner}${LEGAL.tradeName ? `, ${LEGAL.tradeName}` : ''}, ${LEGAL.street}, ${LEGAL.zip} ${LEGAL.city}, E-Mail: ${LEGAL.email}`;

export const SITE = 'https://stellen-scan.site';

export function widerrufText() {
  return `WIDERRUFSBELEHRUNG

Widerrufsrecht
Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.
Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsabschlusses.
Um Ihr Widerrufsrecht auszuüben, müssen Sie uns (${address()}) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder E-Mail) über Ihren Entschluss, diesen Vertrag zu widerrufen, informieren. Sie können dafür das beigefügte Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist. Sie können den Widerruf auch über die Widerrufsfunktion auf unserer Webseite erklären: ${SITE}/widerrufen (Schaltfläche „Widerruf bestätigen“).
Zur Wahrung der Widerrufsfrist reicht es aus, dass Sie die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absenden.

Folgen des Widerrufs
Wenn Sie diesen Vertrag widerrufen, haben wir Ihnen alle Zahlungen, die wir von Ihnen erhalten haben, unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über Ihren Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das Sie bei der ursprünglichen Transaktion eingesetzt haben, es sei denn, mit Ihnen wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden Ihnen wegen dieser Rückzahlung Entgelte berechnet.
Haben Sie verlangt, dass die Dienstleistungen während der Widerrufsfrist beginnen sollen, so haben Sie uns einen angemessenen Betrag zu zahlen, der dem Anteil der bis zu dem Zeitpunkt, zu dem Sie uns von der Ausübung des Widerrufsrechts hinsichtlich dieses Vertrags unterrichten, bereits erbrachten Dienstleistungen im Vergleich zum Gesamtumfang der im Vertrag vorgesehenen Dienstleistungen entspricht.

Ende der Widerrufsbelehrung

MUSTER-WIDERRUFSFORMULAR
(Wenn Sie den Vertrag widerrufen wollen, dann füllen Sie bitte dieses Formular aus und senden Sie es zurück.)
An ${address()}
Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über den Kauf der folgenden Waren (*)/die Erbringung der folgenden Dienstleistung (*)
Bestellt am (*)/erhalten am (*)
Name des/der Verbraucher(s)
Anschrift des/der Verbraucher(s)
Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier)
Datum
(*) Unzutreffendes streichen.`;
}

export function agbText() {
  const prices = PLANS.map((p) => `- ${p.name}: ${p.price} pro Monat. ${p.term}`).join('\n');
  return `ALLGEMEINE GESCHÄFTSBEDINGUNGEN (Stand: ${LEGAL.updated})

§ 1 Geltungsbereich und Anbieter
Diese Allgemeinen Geschäftsbedingungen gelten für alle Verträge über die Nutzung von Stellen-Scan unter stellen-scan.site. Anbieter ist ${address()} (im Folgenden „wir“). Abweichende Bedingungen der Nutzer gelten nicht. Unser Angebot richtet sich an Verbraucher und Unternehmer. Vertragssprache ist Deutsch.

§ 2 Leistungen
Stellen-Scan sucht anhand des Suchprofils (Rollen, Ort, Umkreis und weitere Angaben) Arbeitgeber in der Region und liest deren öffentlich zugängliche Karriereseiten sowie öffentliche Stellenbörsen aus. Passende Stellen werden im Dashboard angezeigt und per E-Mail gemeldet.
- Startscan: Nach der Registrierung führen wir einmalig und kostenlos einen Scan durch. Ohne Abo zeigen wir dir davon die ersten 10 passenden Stellen und 15 Firmen im Dashboard, mit Abo alle.
- Kostenlos: Danach prüfen wir die Firmen einmal pro Woche und schicken dir freitags die drei besten neuen passenden Stellen per E-Mail; weitere neue Stellen siehst du mit Abo. Dafür ist kein Abo nötig. Du kannst die Mails jederzeit abbestellen, indem du dein Konto löschst.
- Abo: Wir prüfen die Karriereseiten der ausgewählten Firmen häufiger, im gewählten Rhythmus (täglich, zweimal oder einmal pro Woche), zeigen alle Stellen und Firmen und schicken alle neuen passenden Stellen per E-Mail. Ist nichts Neues dabei, verschicken wir keine Mail.
Wir bemühen uns um vollständige und passende Ergebnisse, schulden aber keinen bestimmten Erfolg: Wir können nicht garantieren, dass jede offene Stelle gefunden wird, dass Angaben der Arbeitgeber richtig und aktuell sind oder dass eine Bewerbung erfolgreich ist. Die Einordnung von Stellen erfolgt teilweise automatisch mithilfe von KI und kann im Einzelfall danebenliegen. Wir vermitteln keine Arbeitsverhältnisse und sind nicht Vertragspartner von Arbeitgebern.

§ 3 Konto
Für die Nutzung ist ein Konto mit gültiger E-Mail-Adresse nötig. Die Zugangsdaten sind geheim zu halten. Ein Konto ist persönlich und nicht übertragbar. Du kannst dein Konto jederzeit löschen; ein laufendes Abo endet damit ebenfalls.

§ 4 Vertragsschluss
Mit der Registrierung kommt ein kostenloser Nutzungsvertrag über den Startscan und das Dashboard zustande. Das Abo schließt du im Bereich „Abo“ ab: Du wählst ein Abo, siehst Preis, Laufzeit und Kündigungsmöglichkeit, bestätigst den Hinweis zum Widerrufsrecht und klickst auf „Zahlungspflichtig abonnieren“. Bis zu diesem Klick kannst du deine Auswahl jederzeit ändern oder abbrechen. Mit dem Klick gibst du ein verbindliches Angebot ab. Anschließend leiten wir dich zu unserem Zahlungsdienst Stripe weiter, wo du deine Zahlungsart hinterlegst. Der Vertrag kommt zustande, sobald die Zahlung bestätigt ist; brichst du bei Stripe ab, kommt kein Vertrag zustande. Nach Vertragsschluss schicken wir dir eine Bestätigung mit diesen AGB und der Widerrufsbelehrung per E-Mail. Diese AGB kannst du außerdem jederzeit unter ${SITE}/agb abrufen, drucken oder speichern.

§ 5 Preise und Zahlung
${prices}
${VAT_NOTE}
Der Preis wird monatlich im Voraus über Stripe abgerechnet, zuerst bei Abschluss und danach jeweils zum Beginn eines neuen Monats. Du kannst die Zahlungsarten nutzen, die Stripe im Bestellvorgang anbietet. Rechnungen findest du im Kundenportal unter „Abo“.
Du kannst zwischen den Abos wechseln. Der Preisunterschied für den Rest des Monats wird anteilig berechnet und mit der nächsten Monatsrechnung verrechnet. Wechselst du zu „3 Monate“, beginnt dessen Mindestlaufzeit von drei Monaten mit dem Wechsel. Wie oft wir dir Mails schicken (täglich, zweimal oder einmal pro Woche), stellst du im Bereich „Abo“ selbst ein; das ändert den Preis nicht.

§ 6 Laufzeit und Kündigung
Das Abo „Monatlich“ läuft jeweils einen Monat und verlängert sich automatisch um einen weiteren Monat, wenn es nicht gekündigt wird. Du kannst jederzeit zum Ende des laufenden Monats kündigen, ohne Frist. Das Abo „3 Monate“ hat eine Mindestlaufzeit von drei Monaten ab Abschluss; eine Kündigung wird frühestens zum Ende dieser drei Monate wirksam. Danach verlängert es sich jeweils um einen Monat und ist jederzeit zum Ende des laufenden Monats kündbar. Bis zum Ende bleibt der Dienst nutzbar; bereits gezahlte Beträge für den laufenden Monat werden nicht anteilig erstattet. Das gesetzliche Widerrufsrecht bleibt davon unberührt.
Kündigen kannst du online über ${SITE}/kuendigen (auch ohne Anmeldung), im Dashboard unter „Abo“ über das Kundenportal oder per E-Mail an ${LEGAL.email}.
Das Recht beider Seiten zur außerordentlichen Kündigung aus wichtigem Grund bleibt unberührt. Ein wichtiger Grund für uns liegt insbesondere vor, wenn der Dienst missbräuchlich genutzt wird (§ 7) oder du mit der Zahlung von zwei Monatsbeiträgen in Verzug bist.

§ 7 Pflichten der Nutzer
Bitte mach im Suchprofil nur zutreffende Angaben. Nicht erlaubt ist insbesondere, den Dienst automatisiert abzufragen, die Ergebnisse systematisch auszulesen oder weiterzuverkaufen, den Zugang mit anderen zu teilen oder mehrere Konten anzulegen, um Begrenzungen zu umgehen, und als eigene Firma Seiten einzutragen, deren Abruf rechtswidrig wäre oder Dritte schädigen könnte.

§ 8 Verfügbarkeit
Wir halten den Dienst so gut wie möglich erreichbar, können aber keine ständige Verfügbarkeit zusagen. Wartungen, Störungen bei Dienstleistern und Änderungen an den Karriereseiten der Arbeitgeber können dazu führen, dass ein Lauf ausfällt, sich verschiebt oder einzelne Seiten zeitweise nicht gelesen werden können. Fällt ein Lauf aus, holen wir ihn nach Möglichkeit nach.

§ 9 Gewährleistung und Haftung
Es gelten die gesetzlichen Rechte bei Mängeln, für digitale Produkte die §§ 327 ff. BGB.
Wir haften unbeschränkt bei Vorsatz und grober Fahrlässigkeit, bei der Verletzung von Leben, Körper oder Gesundheit, nach dem Produkthaftungsgesetz und soweit wir eine Garantie übernommen haben. Bei leichter Fahrlässigkeit haften wir nur für die Verletzung wesentlicher Vertragspflichten, also solcher Pflichten, deren Erfüllung die ordnungsgemäße Durchführung des Vertrags erst ermöglicht und auf deren Einhaltung du regelmäßig vertrauen darfst. In diesem Fall ist die Haftung auf den vorhersehbaren, vertragstypischen Schaden begrenzt. Im Übrigen ist die Haftung bei leichter Fahrlässigkeit ausgeschlossen. Für Inhalte der Stellenanzeigen und der verlinkten Seiten von Arbeitgebern sind diese selbst verantwortlich.

§ 10 Änderungen
Wir können den Dienst weiterentwickeln, solange der vereinbarte Kern der Leistung erhalten bleibt. Änderungen dieser AGB oder der Preise eines laufenden Abos teilen wir mindestens sechs Wochen vorher per E-Mail mit. Sie gelten nur, wenn du ausdrücklich zustimmst. Stimmst du nicht zu, läuft das Abo zu den bisherigen Bedingungen weiter; beide Seiten können es dann zum Monatsende kündigen.

§ 11 Schlussbestimmungen
Es gilt das Recht der Bundesrepublik Deutschland unter Ausschluss des UN-Kaufrechts. Bist du Verbraucher, gilt diese Rechtswahl nur, soweit dir dadurch nicht der Schutz zwingender Vorschriften des Staates entzogen wird, in dem du deinen gewöhnlichen Aufenthalt hast. Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen. Sollte eine Bestimmung dieser AGB unwirksam sein, bleiben die übrigen Bestimmungen wirksam.`;
}

const date = (d: Date, withTime = false) =>
  d.toLocaleString('de-DE', {
    timeZone: 'Europe/Berlin',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });

/** Vertragsbestätigung nach dem Abschluss eines Abos (§ 312f Abs. 2 BGB), als Text-Mail. */
export function contractConfirmation({ plan, start, consentAt, subscriptionId }: { plan: Plan | undefined; start: Date; consentAt: string | null; subscriptionId: string }) {
  const planLine = plan ? `${plan.name}, ${plan.price} pro Monat. ${plan.term}` : 'Stellen-Scan Abo';
  const consent = consentAt
    ? `Am ${date(new Date(consentAt), true)} Uhr hast du ausdrücklich verlangt, dass wir schon vor Ablauf der Widerrufsfrist mit dem Abo beginnen, und bestätigt, dass du bei einem Widerruf einen Anteil für die bis dahin erbrachten Leistungen zahlst.`
    : '';
  return `Hallo,

vielen Dank für dein Abo bei Stellen-Scan. Hiermit bestätigen wir den Vertrag.

Vertrag: ${planLine}
Vertragsnummer: ${subscriptionId}
Beginn: ${date(start)}
Laufzeit: ${plan && plan.minMonths > 1 ? 'Mindestlaufzeit drei Monate, danach monatliche Verlängerung' : 'jeweils ein Monat, verlängert sich automatisch um einen Monat'}
Kündigung: ${plan && plan.minMonths > 1 ? 'frühestens zum Ende der Mindestlaufzeit, danach zum Ende des bezahlten Monats' : 'jederzeit zum Ende des bezahlten Monats'}, z. B. über ${SITE}/kuendigen
${VAT_NOTE}

${consent}
Widerrufen kannst du innerhalb von 14 Tagen ab heute, am einfachsten über ${SITE}/widerrufen. Die Einzelheiten stehen in der Widerrufsbelehrung unten.

Viele Grüße
${LEGAL.owner}
Stellen-Scan

----------------------------------------------------------------

${agbText()}

----------------------------------------------------------------

${widerrufText()}
`;
}
