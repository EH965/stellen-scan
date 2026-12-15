// Erfundene Firmenzeichen für die Beispiel-Mail auf der Startseite (keine echten Marken).

export function MusterAerospaceLogo({ className = '', size }: { className?: string; size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
      <rect width="40" height="40" rx="8" fill="#1d3a6e" />
      <path d="M7 27.5 31.5 10.5 25 19.5l8.5 1.5-22 8.5 3-4.5z" fill="#ffffff" />
      <path d="M8 31h24" stroke="#7fa6e3" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function NordringRoboticsLogo({ className = '', size }: { className?: string; size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
      <rect width="40" height="40" rx="8" fill="#ffffff" />
      <rect x="0.5" y="0.5" width="39" height="39" rx="7.5" fill="none" stroke="#e3e5e8" />
      <circle cx="20" cy="20" r="10" fill="none" stroke="#e46f1c" strokeWidth="4" />
      <circle cx="20" cy="10" r="3.2" fill="#0b0c0e" />
      <path d="M20 16v8M16 20h8" stroke="#0b0c0e" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
