'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import GoogleButton, { GOOGLE_LOGIN } from './GoogleButton';

type Mode = 'login' | 'register' | 'reset-request' | 'reset';

const submitLabel: Record<Mode, [string, string]> = {
  login: ['Anmelden', 'Wird angemeldet …'],
  register: ['Konto anlegen', 'Konto wird angelegt …'],
  'reset-request': ['Link schicken', 'Wird geschickt …'],
  reset: ['Passwort speichern', 'Wird gespeichert …'],
};

export default function AuthForm({ mode, next = '/dashboard' }: { mode: Mode; next?: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const supabase = createClient();
    const callback = (target: string) => `${window.location.origin}/auth/callback?next=${encodeURIComponent(target)}`;
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message.includes('Invalid') ? 'E-Mail oder Passwort stimmen nicht.' : error.message);
        window.location.href = next;
        return;
      }
      if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: callback(next) } });
        if (error) throw new Error(error.message);
        if (data.session) {
          window.location.href = next;
          return;
        }
        setDone(`Wir haben dir eine Mail an ${email} geschickt. Klicke auf den Link darin, um dein Konto zu bestätigen.`);
      }
      if (mode === 'reset-request') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: callback('/passwort-neu') });
        if (error) throw new Error(error.message);
        setDone(`Falls ein Konto zu ${email} existiert, ist ein Link zum Zurücksetzen unterwegs.`);
      }
      if (mode === 'reset') {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw new Error(error.message);
        window.location.href = '/dashboard';
        return;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Das hat nicht geklappt. Bitte noch einmal versuchen.');
    }
    setLoading(false);
  }

  if (done) {
    return <div className="rounded-lg bg-positive-soft p-5 text-sm leading-6 text-ink" role="status">{done}</div>;
  }

  return (
    <>
    {GOOGLE_LOGIN && (mode === 'login' || mode === 'register') && <GoogleButton next={next} />}
    <form onSubmit={submit} className="space-y-6">
      {error && <div className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{error}</div>}
      {mode !== 'reset' && (
        <div>
          <label htmlFor="email" className="label">E-Mail</label>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="du@beispiel.de" />
        </div>
      )}
      {mode !== 'reset-request' && (
        <div>
          <label htmlFor="password" className="label">{mode === 'reset' ? 'Neues Passwort' : 'Passwort'}</label>
          <input
            id="password"
            type="password"
            required
            minLength={8}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input"
          />
          {mode !== 'login' && <p className="hint">Mindestens 8 Zeichen.</p>}
          {mode === 'login' && (
            <p className="mt-2 text-right text-sm"><Link href="/passwort-vergessen" className="font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline">Passwort vergessen?</Link></p>
          )}
        </div>
      )}
      <button type="submit" disabled={loading} className="btn btn-primary w-full">
        {loading && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
        {submitLabel[mode][loading ? 1 : 0]}
      </button>
      {mode === 'register' && <p className="text-center text-xs text-ink-subtle">Der Startscan ist kostenlos. Keine Zahlungsdaten nötig.</p>}
    </form>
    </>
  );
}
