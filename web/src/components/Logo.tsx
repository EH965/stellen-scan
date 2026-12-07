import { ScanSearch } from 'lucide-react';

export default function Logo({ inverse = false }: { inverse?: boolean }) {
  return (
    <span className={`flex items-center gap-2 text-lg font-bold ${inverse ? 'text-ink-inverse' : 'text-ink'}`}>
      <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${inverse ? 'bg-ink-inverse text-surface-inverse' : 'bg-primary text-primary-on'}`}>
        <ScanSearch className="h-5 w-5" aria-hidden="true" />
      </span>
      Stellen-Scan
    </span>
  );
}
