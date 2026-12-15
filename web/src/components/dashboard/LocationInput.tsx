'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Check, MapPin } from 'lucide-react';
import type { Place } from '@/lib/places';

/**
 * Ort oder Postleitzahl mit Vorschlagsliste. Wer einen Vorschlag wählt, schickt auch dessen Koordinaten mit;
 * so sucht der Scan am richtigen Ort (Halle an der Saale, nicht Halle in Westfalen). Ohne Auswahl prüft der
 * Server die Eingabe beim Speichern.
 */
export default function LocationInput({ defaultValue, defaultLat, defaultLon, name = 'location', required = true, placeholder = 'z. B. München oder 80331', label, autoFocus }: {
  defaultValue: string; defaultLat?: number | null; defaultLon?: number | null; name?: string; required?: boolean; placeholder?: string; label?: string; autoFocus?: boolean;
}) {
  const [text, setText] = useState(defaultValue);
  const [chosen, setChosen] = useState<{ lat: number; lon: number } | null>(
    defaultLat != null && defaultLon != null ? { lat: defaultLat, lon: defaultLon } : null,
  );
  const [places, setPlaces] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const typed = useRef(false);
  const listId = useId();

  useEffect(() => {
    if (!typed.current) return;
    const q = text.trim();
    if (q.length < 2) return;  // Liste bleibt zu (showList), bis mindestens 2 Zeichen da sind
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/orte?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const data = (await res.json()) as { places: Place[] };
        setPlaces(data.places);
        setActive(data.places.length ? 0 : -1);
        setOpen(true);
      } catch {
        // abgebrochen oder offline: Eingabe bleibt, der Server prüft sie beim Speichern
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [text]);

  function choose(p: Place) {
    typed.current = false;
    setText(p.value);
    setChosen({ lat: p.lat, lon: p.lon });
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || !places.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (a + 1) % places.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a <= 0 ? places.length - 1 : a - 1));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      choose(places[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  const showList = open && text.trim().length >= 2;
  return (
    <div className="relative">
      <input
        id={name}
        name={name}
        required={required}
        autoFocus={autoFocus}
        aria-label={label}
        autoComplete="off"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        className="input pr-9"
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          typed.current = true;
          setText(e.target.value);
          setChosen(null);
        }}
        onKeyDown={onKeyDown}
        onFocus={() => places.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {chosen && <Check className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-positive" aria-label="Ort ausgewählt" />}
      <input type="hidden" name={`${name}_lat`} value={chosen?.lat ?? ''} />
      <input type="hidden" name={`${name}_lon`} value={chosen?.lon ?? ''} />
      {showList && (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-line-control bg-surface-raised py-1 shadow-lg">
          {places.map((p, i) => (
            <li
              key={p.label}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={`flex cursor-pointer items-center gap-2 px-3 py-2 text-sm text-ink ${i === active ? 'bg-accent-soft' : ''}`}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <MapPin className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden="true" />
              {p.label}
            </li>
          ))}
          {!places.length && (
            <li className="px-3 py-2 text-sm text-ink-muted">{loading ? 'Suche …' : 'Kein Ort in Deutschland gefunden. Bitte anders schreiben oder die Postleitzahl eingeben.'}</li>
          )}
        </ul>
      )}
    </div>
  );
}
