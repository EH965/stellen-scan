'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Stand eines Anschreibens, wie ihn /api/bewerben liefert (siehe lib/bewerben/jobs.ts AppView). */
export type AppView = {
  id: string;
  status: 'running' | 'input' | 'done' | 'failed';
  stage: 1 | 2 | 3;
  phase: string | null;
  error: string | null;
  needs: 'beschreibung' | 'firmendaten' | null;
  message: string | null;
  facts: {
    firma: string | null;
    ansprechpartner: string | null;
    anrede_ansprechpartner: 'Frau' | 'Herr' | null;
    adresse: string[];
  } | null;
  notice: string | null;
  pages: number | null;
  hasPdf: boolean;
  hasDocx: boolean;
  source: string | null;
  title: string | null;
  company: string | null;
  isTest: boolean;
};

export type Problem = { error: string; link?: string | null };

async function call(url: string, body?: unknown, method = 'POST'): Promise<AppView> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: 'Keine Antwort vom Server. Bitte versuch es noch einmal.' }));
  if (!res.ok) throw data as Problem;
  return data as AppView;
}

/** Führt ein Anschreiben Schritt für Schritt aus: der Browser stößt jeden Teilschritt an, bis es fertig ist oder
 *  eine Eingabe braucht. Jeder Aufruf bleibt kurz; schließt man das Fenster, lässt es sich später fortsetzen. */
export function useApplication() {
  const [app, setApp] = useState<AppView | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const drive = useCallback(async (first: AppView) => {
    let cur = first;
    setApp(cur);
    let same = 0;
    while (alive.current && cur.status === 'running') {
      const before = `${cur.stage}/${cur.phase}`;
      cur = await call(`/api/bewerben/${cur.id}/weiter`, {});
      if (!alive.current) return;
      setApp(cur);
      // Läuft der Schritt gerade in einem anderen Tab, kurz warten statt den Server zu fluten
      same = `${cur.stage}/${cur.phase}` === before && cur.status === 'running' ? same + 1 : 0;
      if (same) await new Promise((r) => setTimeout(r, Math.min(5000, 1500 * same)));
      if (same > 40) throw { error: 'Das dauert ungewöhnlich lange. Bitte lade die Seite neu.' } as Problem;
    }
  }, []);

  const run = useCallback(
    async (fn: () => Promise<AppView>) => {
      setBusy(true);
      setProblem(null);
      try {
        await drive(await fn());
      } catch (e) {
        if (alive.current) setProblem((e as Problem)?.error ? (e as Problem) : { error: 'Dabei ist etwas schiefgegangen. Bitte versuch es noch einmal.' });
      } finally {
        if (alive.current) setBusy(false);
      }
    },
    [drive],
  );

  const start = useCallback((body: { postingUrl?: string; test?: boolean }) => run(() => call('/api/bewerben/start', body)), [run]);
  const open = useCallback((id: string) => run(() => call(`/api/bewerben/${id}`, undefined, 'GET')), [run]);
  const send = useCallback((input: unknown) => (app ? run(() => call(`/api/bewerben/${app.id}/weiter`, { input })) : Promise.resolve()), [app, run]);
  const reset = useCallback(() => {
    setApp(null);
    setProblem(null);
  }, []);

  return { app, problem, busy, start, open, send, reset };
}
