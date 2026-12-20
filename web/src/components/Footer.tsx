import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="on-inverse mt-auto bg-surface-inverse text-ink-inverse">
      <div className="mx-auto max-w-container px-6 py-12">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-3">
          <div>
            <h2 className="mb-4 text-lg font-semibold">Stellen-Scan</h2>
            <p className="max-w-xs text-sm leading-relaxed text-ink-inverse-muted">
              Prüft die Karriereseiten der Firmen, die zu dir passen, und schickt dir neue Stellen per Mail.
            </p>
          </div>
          <div>
            <h2 className="mb-4 text-lg font-semibold">Links</h2>
            <ul className="space-y-3 text-sm">
              {[['/#so-funktioniert-es', 'So funktioniert es'], ['/#preise', 'Preise'], ['/#faq', 'FAQ'], ['/jobs', 'Jobs nach Stadt'], ['/creator', 'Creator-Programm'], ['/dashboard', 'Dashboard']].map(([href, label]) => (
                <li key={href}><Link href={href} className="text-ink-inverse-muted transition-colors hover:text-ink-inverse">{label}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="mb-4 text-lg font-semibold">Rechtliches</h2>
            <ul className="space-y-3 text-sm">
              {[['/impressum', 'Impressum'], ['/datenschutz', 'Datenschutz'], ['/agb', 'AGB und Widerruf'], ['/kontakt', 'Kontakt'], ['/kuendigen', 'Verträge hier kündigen'], ['/widerrufen', 'Vertrag widerrufen']].map(([href, label]) => (
                <li key={href}><Link href={href} className="text-ink-inverse-muted transition-colors hover:text-ink-inverse">{label}</Link></li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-12 border-t border-white/15 pt-8 text-center text-sm text-ink-inverse-muted">
          © {new Date().getFullYear()} Stellen-Scan. Alle Rechte vorbehalten.
        </div>
      </div>
    </footer>
  );
}
