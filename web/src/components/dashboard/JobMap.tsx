'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Map as MapLibreMap, Marker, Popup } from 'maplibre-gl';
import { ExternalLink, MapPin, Search, X } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import type { UserPosting } from '@/lib/types';

/** Kartenstil von OpenFreeMap (frei, ohne Konto und Cookies). Geladen wird er erst, wenn jemand die Karte öffnet. */
const STYLE = 'https://tiles.openfreemap.org/styles/positron';
const WORKER = '/vendor/maplibre-gl-worker.mjs';
const MUNICH: [number, number] = [11.576, 48.137];
/** Punkte, die auf dem Bildschirm näher beieinander liegen, werden zu einem Kreis mit Zahl zusammengefasst. */
const CLUSTER_PX = 52;
const NONE: ReadonlySet<string> = new Set();

/** Eine Firma an einem Ort: ein Punkt mit Logo und Zahl der Stellen. */
type Group = {
  key: string;
  lat: number;
  lon: number;
  items: UserPosting[];
  company: string;
  employerId: string | null;
  hasLogo: boolean;
  location: string | null;
};
type Area = { w: number; s: number; e: number; n: number };
type Lib = typeof import('maplibre-gl');

function groupByFirm(items: UserPosting[]): Group[] {
  const groups = new Map<string, Group>();
  for (const item of items) {
    const p = item.postings;
    if (p?.lat == null || p?.lon == null) continue;
    const key = `${p.employer_id ?? p.company}@${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;
    const g = groups.get(key) ?? {
      key,
      lat: p.lat,
      lon: p.lon,
      items: [],
      company: p.company,
      employerId: p.employer_id,
      hasLogo: Boolean(p.employers?.logo_url || p.employers?.website),
      location: p.location,
    };
    g.items.push(item);
    groups.set(key, g);
  }
  return [...groups.values()];
}

const LEGAL_FORM = /^(gmbh|ag|se|kg|kgaa|mbh|co\.?|&|ug|e\.v\.|inc\.?|ltd\.?)$/i;

function initials(company: string): string {
  const words = company.split(/\s+/).filter((w) => w && !LEGAL_FORM.test(w));
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)).toUpperCase();
}

/** Logo der Firma (über unseren Server) oder ihre Anfangsbuchstaben, wenn es keins gibt. */
function logoNode(g: Group, imgClass = ''): HTMLElement {
  const fallback = () => {
    const s = document.createElement('span');
    s.className = 'jobmap-initials';
    s.textContent = initials(g.company);
    return s;
  };
  if (!g.employerId || !g.hasLogo) return fallback();
  const img = document.createElement('img');
  img.src = `/api/logo/${g.employerId}`;
  img.alt = '';
  img.loading = 'lazy';
  if (imgClass) img.className = imgClass;
  img.addEventListener('error', () => img.replaceWith(fallback()));
  return img;
}

function count(n: number) {
  return `${n} ${n === 1 ? 'Stelle' : 'Stellen'}`;
}

/** Inhalt des Fensters über dem Punkt. Aus DOM-Knoten statt HTML-Text: Titel und Firmen kommen von fremden Seiten. */
function popupNode(gs: Group[]): HTMLElement {
  const box = document.createElement('div');
  box.className = 'max-h-[340px] w-[300px] overflow-y-auto p-3';
  gs.forEach((g, i) => {
    const head = document.createElement('div');
    head.className = `flex items-center gap-3 pr-7 ${i ? 'mt-2 border-t-4 border-[#f4f5f6] pt-3' : ''}`;
    const logo = document.createElement('span');
    logo.className = 'flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#e3e5e8] bg-white';
    logo.append(logoNode(g, 'h-full w-full object-contain p-1'));
    const text = document.createElement('div');
    text.className = 'min-w-0';
    const name = document.createElement('div');
    name.className = 'truncate text-sm font-semibold';
    name.textContent = g.company;
    const sub = document.createElement('div');
    sub.className = 'truncate text-xs text-[#646a73]';
    sub.textContent = [g.location, count(g.items.length)].filter(Boolean).join(' · ');
    text.append(name, sub);
    head.append(logo, text);

    const list = document.createElement('ul');
    list.className = 'mb-1 mt-2 divide-y divide-[#e3e5e8] border-t border-[#e3e5e8]';
    for (const item of g.items.slice(0, 5)) {
      const p = item.postings!;
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = p.link_url ?? p.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.className = 'block py-2 text-sm font-medium leading-snug text-[#0b0c0e] hover:underline';
      a.textContent = `${p.title} ↗`;
      li.append(a);
      list.append(li);
    }
    box.append(head, list);
    if (g.items.length > 5) {
      const more = document.createElement('div');
      more.className = 'pb-1 text-xs text-[#646a73]';
      more.textContent = `und ${g.items.length - 5} weitere links in der Liste`;
      box.append(more);
    }
  });
  return box;
}

type MarkerEntry = { marker: Marker; el: HTMLElement; groups: string[] };

export default function JobMap({ items }: { items: UserPosting[] }) {
  const groups = useMemo(() => groupByFirm(items), [items]);
  const byKey = useMemo(() => new Map(groups.map((g) => [g.key, g])), [groups]);
  const keyOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const g of groups) for (const it of g.items) m.set(it.posting_url, g.key);
    return m;
  }, [groups]);

  const container = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const lib = useRef<Lib | null>(null);
  const popup = useRef<Popup | null>(null);
  const markers = useRef(new Map<string, MarkerEntry>());
  const hot = useRef<{ hover: ReadonlySet<string>; active: ReadonlySet<string> }>({ hover: NONE, active: NONE });

  const [hover, setHover] = useState<ReadonlySet<string>>(NONE);
  const [active, setActive] = useState<ReadonlySet<string>>(NONE);
  const [selected, setSelected] = useState<ReadonlySet<string> | null>(null);
  const [area, setArea] = useState<Area | null>(null);
  const [moved, setMoved] = useState(false);
  const [failed, setFailed] = useState(false);
  const withoutPlace = items.length - groups.reduce((n, g) => n + g.items.length, 0);

  // Welche Stellen links stehen: alle, nur die des angeklickten Punkts oder nur die im gewählten Kartenausschnitt
  const shown = useMemo(() => {
    if (selected) return items.filter((it) => selected.has(keyOf.get(it.posting_url) ?? ''));
    if (area) {
      return items.filter((it) => {
        const p = it.postings;
        return p?.lat != null && p?.lon != null && p.lat >= area.s && p.lat <= area.n && p.lon >= area.w && p.lon <= area.e;
      });
    }
    return items;
  }, [items, keyOf, selected, area]);

  function paint() {
    const { hover: h, active: a } = hot.current;
    markers.current.forEach(({ el, groups: gs }) => el.classList.toggle('is-hot', gs.some((k) => h.has(k) || a.has(k))));
  }

  /** Fenster über einem Punkt öffnen. select: links nur diese Stellen zeigen (Klick auf der Karte). */
  function open(gs: Group[], select: boolean) {
    const m = map.current;
    const L = lib.current;
    if (!m || !L || !gs.length) return;
    const keys = new Set(gs.map((g) => g.key));
    const lat = gs.reduce((s, g) => s + g.lat, 0) / gs.length;
    const lon = gs.reduce((s, g) => s + g.lon, 0) / gs.length;
    const next = new L.Popup({ offset: 26, maxWidth: '320px', className: 'jobmap-popup', focusAfterOpen: false })
      .setLngLat([lon, lat])
      .setDOMContent(popupNode(gs));
    const old = popup.current;
    popup.current = next;
    old?.remove();
    next.on('close', () => {
      if (popup.current !== next) return; // durch ein neues Fenster ersetzt
      popup.current = null;
      setActive(NONE);
      setSelected(null);
    });
    next.addTo(m);
    setActive(keys);
    if (select) {
      setSelected(keys);
      setArea(null);
    }
  }

  // Karte aufbauen (nur im Browser, die Bibliothek wird erst hier geladen)
  useEffect(() => {
    let cancelled = false;
    const current = markers.current;

    /** Punkte neu zusammenfassen, je nach Zoom: nahe Firmen werden zu einem Kreis mit der Summe der Stellen. */
    function cluster() {
      const m = map.current;
      const L = lib.current;
      if (!m || !L) return;
      const pts = groups
        .map((g) => ({ g, p: m.project([g.lon, g.lat]) }))
        .sort((a, b) => b.g.items.length - a.g.items.length);
      const clusters: { x: number; y: number; members: Group[] }[] = [];
      for (const { g, p } of pts) {
        const near = clusters.find((c) => Math.hypot(c.x - p.x, c.y - p.y) < CLUSTER_PX);
        if (near) near.members.push(g);
        else clusters.push({ x: p.x, y: p.y, members: [g] });
      }
      const next = new Map<string, Group[]>();
      for (const c of clusters) {
        const keys = c.members.map((g) => g.key).sort();
        next.set(keys.length === 1 ? `g:${keys[0]}` : `c:${keys.join('|')}`, c.members);
      }
      current.forEach((entry, key) => {
        if (!next.has(key)) {
          entry.marker.remove();
          current.delete(key);
        }
      });
      next.forEach((members, key) => {
        if (current.has(key)) return;
        const total = members.reduce((n, g) => n + g.items.length, 0);
        const el = document.createElement('button');
        el.type = 'button';
        let lngLat: [number, number];
        if (members.length === 1) {
          const g = members[0];
          lngLat = [g.lon, g.lat];
          el.className = 'jobmap-pin';
          el.setAttribute('aria-label', `${g.company}${g.location ? `, ${g.location}` : ''}: ${count(total)}`);
          const face = document.createElement('span');
          face.className = 'jobmap-face';
          face.append(logoNode(g));
          if (total > 1) {
            const badge = document.createElement('span');
            badge.className = 'jobmap-count';
            badge.textContent = String(total);
            face.append(badge);
          }
          el.append(face);
          el.addEventListener('click', (ev) => {
            ev.stopPropagation();
            open([g], true);
          });
        } else {
          lngLat = [members.reduce((s, g) => s + g.lon, 0) / members.length, members.reduce((s, g) => s + g.lat, 0) / members.length];
          const size = total >= 100 ? 54 : total >= 20 ? 46 : 38;
          el.className = 'jobmap-cluster';
          el.style.width = el.style.height = `${size}px`;
          el.textContent = String(total);
          el.setAttribute('aria-label', `${count(total)} bei ${members.length} Firmen, zum Vergrößern klicken`);
          el.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const b = new L.LngLatBounds();
            for (const g of members) b.extend([g.lon, g.lat]);
            const ne = b.getNorthEast();
            const sw = b.getSouthWest();
            // Firmen an (fast) derselben Adresse: Vergrößern hilft nicht, also gleich alle zeigen
            if (m.getZoom() >= 15 || (ne.lat - sw.lat < 0.002 && ne.lng - sw.lng < 0.003)) open(members, true);
            else m.fitBounds(b, { padding: 90, maxZoom: 16 });
          });
        }
        const keys = members.map((g) => g.key);
        el.addEventListener('mouseenter', () => setHover(new Set(keys)));
        el.addEventListener('mouseleave', () => setHover(NONE));
        const marker = new L.Marker({ element: el }).setLngLat(lngLat).addTo(m);
        current.set(key, { marker, el, groups: keys });
      });
      paint();
    }

    (async () => {
      const L = await import('maplibre-gl');
      if (cancelled || !container.current) return;
      L.setWorkerUrl(WORKER); // vom Bundler nicht mitgeliefert, liegt unter public/vendor
      lib.current = L;
      const m = new L.Map({
        container: container.current,
        style: STYLE,
        center: groups[0] ? [groups[0].lon, groups[0].lat] : MUNICH,
        zoom: 10,
        attributionControl: { compact: true },
      });
      map.current = m;
      m.addControl(new L.NavigationControl({ showCompass: false }), 'top-right');
      m.on('error', (e) => {
        if (String(e.error?.message ?? '').includes('style')) setFailed(true);
      });
      if (groups.length > 1) {
        const b = new L.LngLatBounds();
        for (const g of groups) b.extend([g.lon, g.lat]);
        m.fitBounds(b, { padding: 60, maxZoom: 12, duration: 0 });
      }
      // Punkte werden beim Neuzeichnen ersetzt, ohne dass "mouseleave" kommt: Hervorhebung vom Überfahren löschen
      // Von Hand verschoben oder gezoomt? MapLibre gibt das beim Zoomen mit dem Mausrad nicht zuverlässig an,
      // deshalb zählt jede Eingabe auf der Karte (Maus, Rad, Finger, Tasten, Zoom-Knöpfe)
      let byUser = false;
      let lastInput = 0;
      for (const type of ['pointerdown', 'wheel', 'touchstart', 'keydown']) {
        m.getContainer().addEventListener(type, () => {
          lastInput = Date.now();
          if (m.isMoving()) byUser = true;
        }, { passive: true });
      }
      m.on('movestart', () => {
        setHover(NONE);
        byUser = Date.now() - lastInput < 400;
      });
      m.on('moveend', () => {
        cluster();
        if (byUser) setMoved(true);
        byUser = false;
      });
      cluster();
    })().catch(() => setFailed(true));

    return () => {
      cancelled = true;
      popup.current = null;
      current.forEach(({ marker }) => marker.remove());
      current.clear();
      map.current?.remove();
      map.current = null;
    };
  }, [groups]);

  // Hervorhebung zwischen Liste und Karte abgleichen
  useEffect(() => {
    hot.current = { hover, active };
    paint();
  }, [hover, active]);

  // Punkt in der Karte gewählt: Liste zur ersten Stelle dort scrollen
  useEffect(() => {
    if (!active.size || !list.current) return;
    const first = [...active][0];
    list.current.querySelector<HTMLElement>(`[data-place="${CSS.escape(first)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [active]);

  /** Ort in der Liste angeklickt: Karte dorthin, Fenster öffnen (die Liste bleibt, wie sie ist). */
  function focus(key: string) {
    const m = map.current;
    const g = byKey.get(key);
    if (!m || !g) return;
    m.once('moveend', () => open([g], false));
    m.easeTo({ center: [g.lon, g.lat], zoom: Math.max(m.getZoom(), 13) });
  }

  function searchHere() {
    const b = map.current?.getBounds();
    if (!b) return;
    setArea({ w: b.getWest(), s: b.getSouth(), e: b.getEast(), n: b.getNorth() });
    setSelected(null);
    setMoved(false);
    popup.current?.remove();
  }

  function showAll() {
    setSelected(null);
    setArea(null);
    setMoved(false);
    popup.current?.remove();
  }

  const firstSelected = selected && selected.size === 1 ? byKey.get([...selected][0]) : undefined;
  const heading = selected
    ? firstSelected
      ? `${count(shown.length)} bei ${firstSelected.company}`
      : `${count(shown.length)} an diesem Ort`
    : area
      ? `${count(shown.length)} in diesem Kartenausschnitt`
      : count(items.length);

  return (
    <div>
      <div className="grid gap-4 lg:grid-cols-[minmax(300px,400px)_minmax(0,1fr)]">
        <div className="order-2 flex max-h-[70vh] flex-col overflow-hidden rounded-lg border border-line bg-surface-muted lg:order-1">
          <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line bg-surface-raised px-4 py-2">
            <p className="text-sm font-semibold text-ink" aria-live="polite">{heading}</p>
            {(selected || area) && (
              <button type="button" onClick={showAll} className="flex flex-shrink-0 items-center gap-1 rounded-full border border-line px-3 py-1 text-xs font-semibold text-ink-muted hover:border-ink hover:text-ink">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Alle zeigen
              </button>
            )}
          </div>
          <ul ref={list} className="flex-1 space-y-2 overflow-y-auto p-2" aria-label="Stellen">
            {shown.map((item) => {
              const p = item.postings;
              if (!p) return null;
              const key = keyOf.get(item.posting_url);
              const lit = key !== undefined && (hover.has(key) || active.has(key));
              return (
                <li
                  key={item.posting_url}
                  data-place={key}
                  onMouseEnter={() => key && setHover(new Set([key]))}
                  onMouseLeave={() => setHover(NONE)}
                  className={`flex gap-3 rounded-xl border bg-surface-raised p-3 transition-shadow ${lit ? 'border-ink shadow-[0_0_0_1px_var(--ink)]' : 'border-line hover:border-silver'}`}
                >
                  <CompanyLogo id={p.employer_id} hasLogo={Boolean(p.employers?.logo_url || p.employers?.website)} size="lg" />
                  <div className="min-w-0 flex-1">
                    <a href={p.link_url ?? p.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1.5 text-sm font-semibold leading-snug text-ink hover:underline hover:underline-offset-4">
                      {p.title}
                      <ExternalLink className="mt-0.5 h-3 w-3 flex-shrink-0 text-ink-subtle" aria-hidden="true" />
                      <span className="sr-only">(öffnet die Anzeige in neuem Tab)</span>
                    </a>
                    <p className="mt-0.5 text-sm text-ink-muted">{p.company}</p>
                    {key ? (
                      <button type="button" onClick={() => focus(key)} className="mt-0.5 flex items-center gap-1 text-left text-sm text-ink-subtle hover:text-ink hover:underline">
                        <MapPin className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
                        {p.location || 'Auf der Karte zeigen'}
                      </button>
                    ) : p.location ? (
                      <p className="mt-0.5 flex items-center gap-1 text-sm text-ink-subtle">
                        <MapPin className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
                        {p.location}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
            {!shown.length && <li className="px-3 py-8 text-center text-sm text-ink-muted">In diesem Ausschnitt liegen keine Stellen.</li>}
          </ul>
        </div>
        <div className="relative order-1 h-[55vh] overflow-hidden rounded-lg border border-line bg-surface-muted lg:order-2 lg:h-[70vh]">
          {/* h-full statt absolute: MapLibre setzt selbst position: relative */}
          <div ref={container} className="h-full w-full" />
          {moved && !failed && (
            <button type="button" onClick={searchHere} className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-on shadow-md hover:bg-primary-hover">
              <Search className="h-4 w-4" aria-hidden="true" />
              In diesem Bereich suchen
            </button>
          )}
          {failed && <p className="absolute inset-x-4 top-4 rounded-lg bg-surface-raised px-4 py-3 text-sm text-ink-muted shadow">Die Karte lässt sich gerade nicht laden. Die Liste links ist vollständig.</p>}
        </div>
      </div>
      {withoutPlace > 0 && (
        <p className="mt-3 text-sm text-ink-subtle">
          {withoutPlace} {withoutPlace === 1 ? 'Stelle hat' : 'Stellen haben'} keinen Ort und {withoutPlace === 1 ? 'steht' : 'stehen'} nur in der Liste.
        </p>
      )}
    </div>
  );
}
