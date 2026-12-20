/** "Neu" im Dashboard: neu ist, was seit dem vorigen Besuch dazugekommen ist. Ein Besuch endet nach einer Stunde ohne
 *  Aufruf der Stellen-Seite; solange er läuft, bleibt "Neu" stehen. */
export const VISIT_GAP_MS = 60 * 60 * 1000;

/** Stichtag für "Neu": Stellen mit found_at danach sind neu. null = erster Besuch, alles ist neu. */
export function newSince(lastVisit: string | null | undefined, prevVisit: string | null | undefined, now = Date.now()): string | null {
  if (!lastVisit) return null;
  return now - Date.parse(lastVisit) > VISIT_GAP_MS ? lastVisit : (prevVisit ?? null);
}
