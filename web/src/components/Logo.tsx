import { BrandMark } from '@/lib/brand-mark';

/** Logo: Lupe im Scan-Rahmen, frei stehend (ohne Kasten), daneben der Schriftzug. */
export default function Logo({ inverse = false }: { inverse?: boolean }) {
  return (
    <span className={`flex items-center gap-2 text-lg font-bold tracking-tight ${inverse ? 'text-ink-inverse' : 'text-ink'}`}>
      <BrandMark size={34} color="currentColor" />
      Stellen-Scan
    </span>
  );
}
