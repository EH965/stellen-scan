'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, CreditCard, Building2, FileText, LayoutDashboard, LogOut, Menu, Settings, UserRound, X } from 'lucide-react';
import Logo from './Logo';
import { createClient } from '@/lib/supabase/client';

const publicLinks = [
  { href: '/#so-funktioniert-es', label: 'So funktioniert es' },
  { href: '/#preise', label: 'Preise' },
  { href: '/#faq', label: 'FAQ' },
];

const accountLinks = [
  { href: '/dashboard/profil', label: 'Suchprofil', icon: UserRound },
  { href: '/dashboard/firmen', label: 'Firmen', icon: Building2 },
  { href: '/dashboard/unterlagen', label: 'Bewerbungsunterlagen', icon: FileText },
  { href: '/dashboard/abo', label: 'Abo & Zahlung', icon: CreditCard },
  { href: '/dashboard/konto', label: 'Konto', icon: Settings },
];

/** Anmeldestatus im Browser: Der Kopf liest kein Cookie auf dem Server, sonst könnten Seiten wie /jobs/... nicht
 *  vorab gebaut werden (Next.js bricht vorgefertigte Seiten ab, die beim Erneuern Cookies lesen). */
export default function HeaderNav() {
  const pathname = usePathname();
  const [authenticated, setAuthenticated] = useState(() => pathname.startsWith('/dashboard'));

  useEffect(() => {
    const supabase = createClient();
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) setAuthenticated(Boolean(data.session));
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setAuthenticated(Boolean(session)));
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (!menuRef.current?.contains(e.target as Node)) setProfileOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setProfileOpen(false);
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  async function logout() {
    await createClient().auth.signOut();
    window.location.href = '/';
  }

  const linkClass = (href: string) =>
    `text-sm transition-colors hover:text-ink ${pathname === href ? 'font-semibold text-ink' : 'font-medium text-ink-muted'}`;

  return (
    <header className="relative z-50 border-b border-line bg-surface/95 backdrop-blur">
      <nav className="mx-auto flex h-header max-w-container items-center justify-between px-4 sm:px-6" aria-label="Hauptnavigation">
        <Link href="/" onClick={() => setMenuOpen(false)} aria-label="Stellen-Scan Startseite">
          <Logo />
        </Link>

        <div className="hidden items-center gap-7 md:flex">
          {publicLinks.map((l) => (
            <Link key={l.href} href={l.href} className={linkClass(l.href)} aria-current={pathname === l.href ? 'page' : undefined}>
              {l.label}
            </Link>
          ))}
          {authenticated ? (
            <>
              <Link
                href="/dashboard"
                className="btn btn-sm btn-primary"
              >
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                Dashboard
              </Link>
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((o) => !o)}
                  className="flex h-10 items-center gap-2 rounded-lg border border-line-control bg-surface-raised px-2.5 text-ink-muted transition-colors hover:border-ink hover:text-ink"
                  aria-label="Kontomenü öffnen"
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                >
                  <UserRound className="h-5 w-5" aria-hidden="true" />
                  <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${profileOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                <div
                  role="menu"
                  className={`absolute right-0 top-[calc(100%+10px)] w-56 origin-top-right rounded-lg border border-line bg-surface-raised p-1.5 shadow-menu transition-all duration-150 ${profileOpen ? 'visible translate-y-0 scale-100 opacity-100' : 'invisible -translate-y-1 scale-95 opacity-0'}`}
                >
                  {accountLinks.map((l) => (
                    <Link key={l.href} href={l.href} onClick={() => setProfileOpen(false)} role="menuitem" className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-surface-muted hover:text-ink">
                      <l.icon className="h-4 w-4" aria-hidden="true" />
                      {l.label}
                    </Link>
                  ))}
                  <div className="my-1 border-t border-line" />
                  <button onClick={logout} role="menuitem" className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-medium text-ink-muted hover:bg-danger-soft hover:text-danger">
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Abmelden
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <Link href="/login" className={linkClass('/login')}>Login</Link>
              <Link href="/registrieren" className="btn btn-sm btn-primary">Kostenlos testen</Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-line-control text-ink md:hidden"
          aria-label={menuOpen ? 'Menü schließen' : 'Menü öffnen'}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>

      {menuOpen && (
        <div className="absolute left-0 right-0 top-full border-b border-line bg-surface px-4 py-5 shadow-menu md:hidden">
          <div className="flex flex-col gap-1">
            {(authenticated ? [{ href: '/dashboard', label: 'Dashboard' }, ...accountLinks] : []).map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-3 font-medium text-ink hover:bg-surface-muted">{l.label}</Link>
            ))}
            {publicLinks.map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-3 font-medium text-ink hover:bg-surface-muted">{l.label}</Link>
            ))}
            {authenticated ? (
              <button onClick={logout} className="rounded-lg px-3 py-3 text-left font-medium text-danger hover:bg-danger-soft">Abmelden</button>
            ) : (
              <>
                <Link href="/login" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-3 font-medium text-ink hover:bg-surface-muted">Login</Link>
                <Link href="/registrieren" onClick={() => setMenuOpen(false)} className="btn btn-primary mt-2">Kostenlos testen</Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
