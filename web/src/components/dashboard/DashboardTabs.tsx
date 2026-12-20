'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const tabs = [
  { href: '/dashboard', label: 'Stellen' },
  { href: '/dashboard/firmen', label: 'Firmen' },
  { href: '/dashboard/profil', label: 'Suchprofil' },
  { href: '/dashboard/unterlagen', label: 'Bewerbungsunterlagen' },
  { href: '/dashboard/abo', label: 'Abo & Zahlung' },
  { href: '/dashboard/konto', label: 'Konto' },
];

export default function DashboardTabs() {
  const pathname = usePathname();
  return (
    <nav className="mb-8 flex gap-1 overflow-x-auto border-b border-line" aria-label="Dashboard">
      {tabs.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? 'page' : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm transition-colors ${active ? 'border-accent font-semibold text-ink' : 'border-transparent font-medium text-ink-muted hover:text-ink'}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
