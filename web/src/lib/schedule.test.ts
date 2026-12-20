import { describe, expect, it } from 'vitest';
import { nextScanAt } from './schedule';

describe('nextScanAt', () => {
  it('täglich: am Samstag geht es Montag um 18 Uhr (Winterzeit = 17 Uhr UTC) weiter', () => {
    expect(nextScanAt('daily', new Date('2026-12-19T10:00:00Z')).toISOString()).toBe('2026-12-21T17:00:00.000Z');
  });

  it('täglich: am Montagmittag noch am selben Abend', () => {
    expect(nextScanAt('daily', new Date('2026-12-21T11:00:00Z')).toISOString()).toBe('2026-12-21T17:00:00.000Z');
  });

  it('zweimal pro Woche: dienstags und freitags', () => {
    expect(nextScanAt('every3', new Date('2026-12-21T11:00:00Z')).toISOString()).toBe('2026-12-22T17:00:00.000Z');
    expect(nextScanAt('every3', new Date('2026-12-23T11:00:00Z')).toISOString()).toBe('2026-12-25T17:00:00.000Z');
  });

  it('einmal pro Woche: freitags; Sommerzeit = 16 Uhr UTC', () => {
    expect(nextScanAt('weekly', new Date('2026-07-06T08:00:00Z')).toISOString()).toBe('2026-07-10T16:00:00.000Z');
  });

  it('kurz vor 18 Uhr nicht mehr am selben Tag', () => {
    expect(nextScanAt('daily', new Date('2026-12-21T16:30:00Z')).toISOString()).toBe('2026-12-22T17:00:00.000Z');
  });
});
