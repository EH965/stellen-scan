import { describe, expect, it } from 'vitest';
import { newSince, VISIT_GAP_MS } from './visit';

const at = (iso: string) => Date.parse(iso);

describe('newSince', () => {
  it('erster Besuch: alles ist neu', () => {
    expect(newSince(null, null)).toBeNull();
  });

  it('während des Besuchs bleibt der Stichtag der vorige Besuch', () => {
    const last = '2026-12-20T10:00:00Z';
    expect(newSince(last, '2026-12-18T09:00:00Z', at(last) + 10 * 60 * 1000)).toBe('2026-12-18T09:00:00Z');
  });

  it('nach mehr als einer Stunde Pause beginnt ein neuer Besuch', () => {
    const last = '2026-12-20T10:00:00Z';
    expect(newSince(last, '2026-12-18T09:00:00Z', at(last) + VISIT_GAP_MS + 1)).toBe(last);
  });

  it('zweiter Seitenaufruf im ersten Besuch: noch kein vorheriger Besuch, alles bleibt neu', () => {
    const last = '2026-12-20T10:00:00Z';
    expect(newSince(last, null, at(last) + 60 * 1000)).toBeNull();
  });
});
