import 'server-only';
import { createHash } from 'node:crypto';
import { headers } from 'next/headers';

/** Verkürzter Hash der IP-Adresse für die Missbrauchsbremse; die IP selbst wird nicht gespeichert. */
export async function ipHash() {
  const h = await headers();
  const ip = (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || h.get('x-real-ip') || 'unknown';
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY?.slice(-16) ?? 'stellen-scan';
  return createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 24);
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function clean(value: FormDataEntryValue | null, max: number) {
  return String(value ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
}
