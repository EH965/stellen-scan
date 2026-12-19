'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

/**
 * Vorschau einer Word-Datei direkt im Browser (docx-preview), ohne PDF-Dienst. Zeigt Text, Bilder und Aufbau;
 * Schriften, die der Browser nicht kennt (z. B. Aptos), ersetzt er durch eine ähnliche serifenlose. Seitenumbrüche
 * setzt erst Word, die Vorschau zeigt den Brief daher am Stück. Die Seite wird auf die Breite des Fensters verkleinert.
 */
export default function DocxPreview({ url }: { url: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'laden' | 'fertig' | 'fehler'>('laden');

  useEffect(() => {
    let cancelled = false;
    const el = box.current;
    if (!el) return;
    (async () => {
      try {
        const [res, lib] = await Promise.all([fetch(url, { cache: 'no-store' }), import('docx-preview')]);
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        if (cancelled) return;
        el.innerHTML = '';
        await lib.renderAsync(blob, el, undefined, { inWrapper: false, ignoreLastRenderedPageBreak: true, experimental: true, useBase64URL: true });
        if (cancelled) return;
        // Schriften ohne Ersatz fallen im Browser auf eine Serifenschrift zurück: serifenlosen Ersatz anhängen
        const withFallback = (v: string) => (/(sans-serif|serif|monospace)\s*$/i.test(v) ? v : `${v}, Calibri, Arial, sans-serif`);
        el.querySelectorAll('style').forEach((s) => {
          s.textContent = (s.textContent ?? '').replace(/font-family:\s*([^;}]+)/g, (_m, v: string) => `font-family: ${withFallback(v.trim())}`);
        });
        el.querySelectorAll<HTMLElement>('[style*="font-family"]').forEach((n) => {
          n.style.fontFamily = withFallback(n.style.fontFamily);
        });
        // Seite auf die verfügbare Breite verkleinern
        const pages = Array.from(el.querySelectorAll<HTMLElement>('section.docx'));
        const width = pages[0]?.offsetWidth ?? 0;
        if (width) {
          const z = Math.min(1, (el.clientWidth - 2) / width);
          pages.forEach((p) => { p.style.zoom = String(z); });
        }
        setState('fertig');
      } catch {
        if (!cancelled) setState('fehler');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url]);

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface-muted">
      {state === 'laden' && <p className="flex items-center gap-2 p-4 text-sm text-ink-muted"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Vorschau wird geladen …</p>}
      {state === 'fehler' && <p className="p-4 text-sm text-ink-muted">Die Vorschau ließ sich nicht anzeigen. Die Word-Datei ist davon nicht betroffen.</p>}
      <div ref={box} className="docx-preview overflow-x-hidden bg-white text-black [&_section.docx]:mx-auto [&_section.docx]:shadow-none" aria-label="Vorschau des Anschreibens" />
    </div>
  );
}
