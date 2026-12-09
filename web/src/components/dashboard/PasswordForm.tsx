'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

/** Passwort ändern: erst das aktuelle Passwort prüfen (erneute Anmeldung), dann das neue setzen. */
export default function PasswordForm({ email }: { email: string }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [state, setState] = useState<{ error?: string; ok?: string }>({});
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (next !== repeat) return setState({ error: 'Die beiden neuen Passwörter sind nicht gleich.' });
    if (next === current) return setState({ error: 'Das neue Passwort ist dasselbe wie das alte.' });
    setLoading(true);
    setState({});
    const supabase = createClient();
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password: current });
    if (authError) {
      setLoading(false);
      return setState({ error: 'Das aktuelle Passwort stimmt nicht.' });
    }
    const { error } = await supabase.auth.updateUser({ password: next });
    setLoading(false);
    if (error) return setState({ error: 'Das neue Passwort ließ sich nicht speichern. Es braucht mindestens 8 Zeichen.' });
    setCurrent('');
    setNext('');
    setRepeat('');
    setState({ ok: 'Passwort geändert.' });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {state.error && <div className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{state.error}</div>}
      {state.ok && <div className="rounded-lg bg-positive-soft px-4 py-3 text-sm text-ink" role="status">{state.ok}</div>}
      <div>
        <label htmlFor="pw-current" className="label">Aktuelles Passwort</label>
        <input id="pw-current" type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className="input" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pw-new" className="label">Neues Passwort</label>
          <input id="pw-new" type="password" required minLength={8} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className="input" />
          <p className="hint">Mindestens 8 Zeichen.</p>
        </div>
        <div>
          <label htmlFor="pw-repeat" className="label">Neues Passwort wiederholen</label>
          <input id="pw-repeat" type="password" required minLength={8} autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} className="input" />
        </div>
      </div>
      <button type="submit" disabled={loading} className="btn btn-md btn-secondary">{loading ? 'Wird gespeichert …' : 'Passwort ändern'}</button>
    </form>
  );
}
