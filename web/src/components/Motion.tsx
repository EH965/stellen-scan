'use client';

import { useEffect, useRef, useState } from 'react';

/** Ruft `onEnter` einmal auf, sobald das Element ins Bild scrollt. */
function useInView<T extends Element>(onEnter: () => void, threshold = 0.3) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        onEnter();
        io.disconnect();
      }
    }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [onEnter, threshold]);
  return ref;
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Zahl, die beim ersten Sichtbarwerden von 0 hochzählt (ohne Bewegung bei "Bewegung reduzieren"). */
export function CountUp({ to, duration = 1400 }: { to: number; duration?: number }) {
  const [value, setValue] = useState(to);
  const started = useRef(false);
  const ref = useInView<HTMLSpanElement>(() => {
    if (started.current || reduced()) return;
    started.current = true;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      setValue(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(tick);
    };
    setValue(0);
    requestAnimationFrame(tick);
  }, 0.5);
  return <span ref={ref} className="tabular-nums">{value}</span>;
}

/**
 * Blendet den Inhalt beim Scrollen sanft ein (leicht von unten). Ohne JavaScript und bei "Bewegung reduzieren"
 * ist er sofort sichtbar; `delay` staffelt mehrere Elemente.
 */
export function Reveal({ children, delay = 0, className = '' }: { children: React.ReactNode; delay?: number; className?: string }) {
  const [shown, setShown] = useState(false);
  const ref = useInView<HTMLDivElement>(() => setShown(true), 0.15);
  return (
    <div ref={ref} className={`reveal ${shown ? 'is-shown' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}
