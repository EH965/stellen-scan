import Link from 'next/link';

export const faqs = [
  ['Was ist anders als bei einem Jobportal?', 'Ein Jobportal zeigt dir die Firmen, die dort Anzeigen schalten. Stellen-Scan geht vom Ort aus: Wir suchen alle Firmen in deinem Umkreis, die Leute mit deinem Profil einstellen, auch kleine und mittlere, die selten in Portalen inserieren, und lesen ihre Stellen direkt auf ihrer Karriereseite. So findest du Arbeitgeber, nach denen du nie gesucht hättest.'],
  ['Was ist der Unternehmensscan?', 'Nach dem Anlegen deines Suchprofils suchen wir die Firmen im gewählten Umkreis, die zu deinen Rollen und Branchen passen, und lesen ihre aktuellen Angebote. Du siehst live, welche Firmen wir finden und ob ihre Karriereseite erreichbar ist. Der Startscan ist kostenlos.'],
  ['Woher kommen die Firmen und Stellen?', 'Die Firmen finden wir über eine Liste großer Arbeitgeber, eine KI-Recherche je Branche und Region und über die offene Schnittstelle der Jobbörse der Bundesagentur für Arbeit. Die Stellen lesen wir direkt von den Karriereseiten der Firmen, auch aus Bewerbersystemen wie Personio, Workday, SAP SuccessFactors, Greenhouse oder SmartRecruiters.'],
  ['Wie oft bekomme ich eine Mail?', 'So oft, wie du es im Abo wählst: unter der Woche (montags bis freitags), zweimal pro Woche (dienstags und freitags) oder wöchentlich (freitags), immer um 18 Uhr. Eine Mail kommt nur, wenn es neue passende Stellen gibt.'],
  ['Was heißt „neu“?', 'Beim ersten Lesen einer Firma merken wir uns alle bestehenden Stellen. Gemeldet wird danach nur, was seit dem letzten Lauf dazugekommen ist. Stellen, die nur umbenannt wurden, erkennen wir in den meisten Fällen.'],
  ['Kann ich eigene Firmen hinzufügen?', 'Ja. Im Suchprofil kannst du Wunschfirmen angeben, und im Dashboard unter „Firmen“ trägst du Name und Karriereseite ein. Ab dem nächsten Lauf ist die Firma dabei.'],
  ['Warum wird eine Karriereseite manchmal nicht erkannt?', 'Manche Firmen verstecken ihre Stellen hinter einem Bewerbersystem, das nur im Browser lädt, haben keine eigene Karriereseite oder schützen ihre Seite vor automatischen Abrufen. Dann prüfen wir die Firma über die Jobbörse der Bundesagentur für Arbeit mit. Kennst du die richtige Seite, trägst du sie im Dashboard unter „Firmen“ ein, und ab dem nächsten Lauf lesen wir sie direkt.'],
  ['Werden Zeitarbeit und Vermittler gemeldet?', 'Nein. Personaldienstleister, Zeitarbeitsfirmen und private Vermittler filtern wir heraus.'],
];

export default function Faq() {
  return (
    <div className="mx-auto max-w-3xl">
      <div className="text-center">
        <p className="eyebrow">FAQ</p>
        <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Häufige Fragen</h2>
      </div>
      <div className="mt-10 divide-y divide-line rounded-lg border border-line bg-surface-raised">
        {faqs.map(([q, a]) => (
          <details key={q} className="group px-6 py-5">
            <summary className="cursor-pointer list-none text-lg font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
              <span className="flex items-center justify-between gap-4">{q}<span className="text-ink-subtle transition-transform group-open:rotate-45" aria-hidden="true">+</span></span>
            </summary>
            <p className="mt-3 leading-7 text-ink-muted">{a}</p>
          </details>
        ))}
      </div>
      <p className="mt-8 text-center text-ink-muted">Noch Fragen? <Link href="/impressum" className="font-semibold text-ink underline underline-offset-4">Schreib uns</Link>.</p>
    </div>
  );
}
