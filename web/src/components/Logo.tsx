import { BrandMark } from '@/lib/brand-mark';

/** Logo: Lupe im Scan-Rahmen, frei stehend, daneben der Schriftzug. Hell im dunkelblauen Markenverlauf, auf dunklem Grund weiß. */
export default function Logo({ inverse = false }: { inverse?: boolean }) {
  if (inverse) {
    return (
      <span className="flex items-center gap-2 text-lg font-bold tracking-tight text-ink-inverse">
        <BrandMark size={34} color="currentColor" />
        Stellen-Scan
      </span>
    );
  }
  return (
    <span className="flex items-center gap-2 text-lg font-bold tracking-tight">
      <span className="dark:hidden"><BrandMark size={34} gradientId="ss-logo" /></span>
      <span className="hidden dark:inline"><BrandMark size={34} color="#9db6e3" /></span>
      <span className="text-brand">Stellen-Scan</span>
    </span>
  );
}
