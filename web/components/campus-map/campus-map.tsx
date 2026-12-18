"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { CampusMapData, MapPlace, MapService } from "@/lib/campus-map";

type View = { cx: number; cy: number; w: number };
type Size = { cw: number; ch: number };
type Hit = { place: MapPlace; services: MapService[] };

const MIN_W = 110; // most zoomed in: map units across the view
const PLACE_W = 380; // view width when a place is chosen
const LABEL_PPU = 1.45; // show place names from this zoom (screen px per map unit)

function clampView(v: View, s: Size, W: number, H: number): View {
  const aspect = s.ch / s.cw;
  const w = Math.min(Math.max(v.w, MIN_W), W, H / aspect);
  const h = w * aspect;
  return { w, cx: Math.min(Math.max(v.cx, w / 2), W - w / 2), cy: Math.min(Math.max(v.cy, h / 2), H - h / 2) };
}

const HASH = "place-";
const placeFromHash = (places: MapPlace[]) => {
  const h = decodeURIComponent(location.hash.slice(1));
  return h.startsWith(HASH) ? places.find((x) => x.id === h.slice(HASH.length)) ?? null : null;
};
/** On narrow screens the details card covers the lower half of the map, so chosen places sit higher. */
const placeView = (p: MapPlace, w: number, s: Size | null): View => {
  const narrow = typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches;
  return { cx: p.x, cy: p.y + (narrow && s ? w * (s.ch / s.cw) * 0.27 : 0), w };
};

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Icon({ markup, className = "size-4" }: { markup: string; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
      className={className} dangerouslySetInnerHTML={{ __html: markup }} />
  );
}

export function CampusMap({ data }: { data: CampusMapData }) {
  const { width: W, height: H, groups, places, icons, home } = data;
  const [group, setGroup] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [view, setView] = useState<View>({ cx: home.x + home.w / 2, cy: home.y + home.h / 2, w: home.w });
  const [hint, setHint] = useState(false);

  const mapRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef(view);
  const sizeRef = useRef(size);
  const anim = useRef(0);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  useEffect(() => {
    viewRef.current = view;
    sizeRef.current = size;
  });

  const clamp = useCallback((v: View, s = sizeRef.current) => (s ? clampView(v, s, W, H) : v), [W, H]);
  const homeView = useCallback((s: Size): View => {
    const w = Math.max(home.w, home.h * (s.cw / s.ch));
    return clampView({ cx: home.x + home.w / 2, cy: home.y + home.h / 2, w }, s, W, H);
  }, [home, W, H]);

  const stop = () => cancelAnimationFrame(anim.current);
  const flyTo = useCallback((target: View) => {
    cancelAnimationFrame(anim.current);
    const to = clamp(target);
    const from = viewRef.current;
    if (reducedMotion()) return setView(to);
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 380);
      const e = 1 - (1 - k) ** 3;
      setView({ cx: from.cx + (to.cx - from.cx) * e, cy: from.cy + (to.cy - from.cy) * e, w: from.w + (to.w - from.w) * e });
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }, [clamp]);

  /** Zoom by `factor` (under 1 zooms in) keeping the map point under screen point (sx, sy) still. */
  const zoomAt = useCallback((v: View, sx: number, sy: number, factor: number): View => {
    const s = sizeRef.current;
    if (!s) return v;
    const ppu = s.cw / v.w;
    const ux = v.cx - s.cw / 2 / ppu + sx / ppu;
    const uy = v.cy - s.ch / 2 / ppu + sy / ppu;
    const w = clampView({ ...v, w: v.w * factor }, s, W, H).w;
    const p2 = s.cw / w;
    return clamp({ w, cx: ux - sx / p2 + s.cw / 2 / p2, cy: uy - sy / p2 + s.ch / 2 / p2 });
  }, [clamp, W, H]);

  const select = useCallback((id: string | null, fly = true) => {
    setSelectedId(id);
    history.replaceState(null, "", id ? `#${HASH}${id}` : location.pathname + location.search);
    const p = places.find((x) => x.id === id);
    if (p && fly) flyTo(placeView(p, Math.min(viewRef.current.w, PLACE_W), sizeRef.current));
  }, [places, flyTo]);

  // Measure the map; the first measurement also sets the starting view (a linked place or the campus).
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    let first = true;
    const ro = new ResizeObserver(([entry]) => {
      const s = { cw: entry.contentRect.width, ch: entry.contentRect.height };
      if (!s.cw || !s.ch) return;
      setSize(s);
      sizeRef.current = s;
      if (first) {
        first = false;
        const p = placeFromHash(places);
        if (p) setSelectedId(p.id);
        setView(p ? clampView(placeView(p, PLACE_W, s), s, W, H) : homeView(s));
      } else {
        setView((v) => clampView(v, s, W, H));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [places, homeView, W, H]);

  useEffect(() => {
    const onHash = () => {
      const p = placeFromHash(places);
      if (p) select(p.id);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [places, select]);

  // Ctrl/⌘ + wheel (and trackpad pinch) zooms; a plain wheel keeps scrolling the page and shows a hint.
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    let timer = 0;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) {
        setHint(true);
        clearTimeout(timer);
        timer = window.setTimeout(() => setHint(false), 1500);
        return;
      }
      e.preventDefault();
      stop();
      const r = el.getBoundingClientRect();
      setView((v) => zoomAt(v, e.clientX - r.left, e.clientY - r.top, Math.exp(e.deltaY * 0.0025)));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      clearTimeout(timer);
    };
  }, [zoomAt]);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest("button, a, input")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stop();
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const ps = pointers.current;
    const prev = ps.get(e.pointerId);
    const s = sizeRef.current;
    if (!prev || !s) return;
    if (ps.size === 1) {
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      setView((v) => clamp({ ...v, cx: v.cx - (dx * v.w) / s.cw, cy: v.cy - (dy * v.w) / s.cw }));
    } else if (ps.size === 2) {
      const other = [...ps.entries()].find(([id]) => id !== e.pointerId)![1];
      const r = e.currentTarget.getBoundingClientRect();
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
      const d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      const mx = (e.clientX + other.x) / 2 - r.left, my = (e.clientY + other.y) / 2 - r.top;
      const pdx = (e.clientX - prev.x) / 2, pdy = (e.clientY - prev.y) / 2;
      if (d0 > 0 && d1 > 0) {
        setView((v) => {
          const z = zoomAt(v, mx, my, d0 / d1);
          return clamp({ ...z, cx: z.cx - (pdx * z.w) / s.cw, cy: z.cy - (pdy * z.w) / s.cw });
        });
      }
    }
    ps.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
  };

  const zoomBy = (factor: number) => {
    const s = sizeRef.current;
    if (s) flyTo(zoomAt(viewRef.current, s.cw / 2, s.ch / 2, factor));
  };
  const resetView = () => {
    const s = sizeRef.current;
    if (s) flyTo(homeView(s));
  };

  const onMapKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    const step = viewRef.current.w * 0.15;
    const pan: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (pan[e.key]) {
      const [dx, dy] = pan[e.key];
      flyTo({ ...viewRef.current, cx: viewRef.current.cx + dx, cy: viewRef.current.cy + dy });
    } else if (e.key === "+" || e.key === "=") zoomBy(0.6);
    else if (e.key === "-" || e.key === "_") zoomBy(1 / 0.6);
    else if (e.key === "0") resetView();
    else if (e.key === "Escape" && selectedId) select(null, false);
    else return;
    e.preventDefault();
  };

  const q = query.trim().toLowerCase();
  const hits: Hit[] = useMemo(() => places.flatMap((place) => {
    const services = place.services.filter((s) => (!group || s.group === group) && (!q
      || [s.what, s.where, s.note, place.name, place.short, place.addr, groups[s.group]?.label].join(" ").toLowerCase().includes(q)));
    return services.length ? [{ place, services }] : [];
  }), [places, groups, group, q]);

  const selected = places.find((p) => p.id === selectedId) ?? null;
  const ppu = size ? size.cw / view.w : 0;
  const left = view.cx - view.w / 2;
  const top = size ? view.cy - size.ch / ppu / 2 : 0;
  const vb = size ? `${left} ${top} ${view.w} ${size.ch / ppu}` : `${home.x} ${home.y} ${home.w} ${home.h}`;
  const serviceCount = hits.reduce((n, h) => n + h.services.length, 0);

  const chip = (active: boolean) =>
    `inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border-2 px-4 text-sm font-semibold transition-colors ${active
      ? "border-drexel-navy bg-drexel-navy text-white"
      : "border-slate-300 bg-white text-drexel-navy hover:border-drexel-navy"}`;

  return (
    <div>
      <div className="flex flex-col gap-4 lg:flex-row-reverse lg:items-start lg:justify-between">
        <div role="group" aria-label="Show places for" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <button type="button" aria-pressed={!group} className={chip(!group)} onClick={() => setGroup(null)}>Everything</button>
          {Object.entries(groups).map(([id, g]) => (
            <button key={id} type="button" aria-pressed={group === id} className={chip(group === id)} onClick={() => setGroup(group === id ? null : id)}>
              <span aria-hidden="true" className="size-3 rounded-full ring-2 ring-white" style={{ background: g.color }} />
              {g.label}
            </button>
          ))}
        </div>
        <label className="relative block lg:w-72 lg:shrink-0">
          <span className="sr-only">Search places and services</span>
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500">
            <circle cx="8.5" cy="8.5" r="5.5" /><path d="m13 13 4 4" />
          </svg>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search places or services"
            className="min-h-11 w-full border-2 border-slate-300 bg-white pr-3 pl-9 text-base text-drexel-navy placeholder:text-slate-500 focus:border-drexel-navy focus:outline-none" />
        </label>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div
          ref={mapRef}
          role="region"
          aria-label="Campus map. Drag to move, use the zoom buttons, or focus the map and use the arrow keys and plus or minus. The list of places is next to the map."
          tabIndex={0}
          onKeyDown={onMapKey}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onDoubleClick={(e) => {
            if ((e.target as Element).closest("button, a")) return;
            const r = e.currentTarget.getBoundingClientRect();
            flyTo(zoomAt(viewRef.current, e.clientX - r.left, e.clientY - r.top, 0.5));
          }}
          className="relative h-[min(68vh,28rem)] min-h-[20rem] touch-none overflow-hidden border border-slate-300 bg-[#e9edf2] select-none focus-visible:outline-drexel-gold lg:h-[min(74vh,46rem)] lg:min-h-[32rem] [cursor:grab] active:[cursor:grabbing]"
        >
          <svg aria-hidden="true" className="absolute inset-0 size-full" viewBox={vb} preserveAspectRatio="xMidYMid slice">
            <image href="/campus-map/base.svg" x="0" y="0" width={W} height={H} />
          </svg>

          {size && hits.map(({ place, services }) => {
            const sx = (place.x - left) * ppu, sy = (place.y - top) * ppu;
            if (sx < -60 || sy < -30 || sx > size.cw + 60 || sy > size.ch + 30) return null;
            const isSel = place.id === selectedId;
            const showLabel = isSel || ppu >= LABEL_PPU;
            const dots = services.slice(0, 3);
            return (
              <button
                key={place.id}
                type="button"
                aria-pressed={isSel}
                aria-label={`${place.name}: ${services.map((s) => s.what).join(", ")}`}
                onClick={() => select(isSel ? null : place.id)}
                className={`group absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 ${isSel ? "z-20" : "z-10 hover:z-30 focus-visible:z-30"}`}
                style={{ left: sx, top: sy }}
              >
                <span className={`flex gap-0.5 rounded-full bg-white p-0.5 shadow-md ring-2 transition-transform ${isSel ? "scale-125 ring-drexel-gold" : "ring-white/0 group-hover:scale-110"}`}>
                  {dots.map((s, i) => (
                    <span key={i} className="grid size-7 place-items-center rounded-full text-white" style={{ background: groups[s.group]?.color }}>
                      <Icon markup={icons[s.icon] ?? ""} />
                    </span>
                  ))}
                  {services.length > 3 && <span className="grid h-7 place-items-center px-1 text-xs font-bold text-drexel-navy">+{services.length - 3}</span>}
                </span>
                <span className={`pointer-events-none absolute left-full ml-1 whitespace-nowrap bg-white/95 px-1.5 py-0.5 text-xs font-bold text-drexel-navy shadow-sm ${showLabel ? "" : "hidden group-hover:block group-focus-visible:block"}`}>
                  {place.short}
                </span>
              </button>
            );
          })}

          <div className="absolute top-3 right-3 z-30 flex flex-col border border-slate-300 bg-white shadow-md">
            <MapButton label="Zoom in" d="M10 4v12M4 10h12" onClick={() => zoomBy(0.6)} />
            <MapButton label="Zoom out" d="M4 10h12" onClick={() => zoomBy(1 / 0.6)} />
            <MapButton label="Show the whole campus" d="M4 8V4h4M16 8V4h-4M4 12v4h4M16 12v4h-4" onClick={() => resetView()} />
          </div>

          <p aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-1/2 z-40 mx-auto w-fit -translate-y-1/2 bg-drexel-navy/90 px-4 py-2 text-sm font-semibold text-white transition-opacity ${hint ? "opacity-100" : "opacity-0"}`}>
            Hold Ctrl (⌘ on a Mac) and scroll to zoom
          </p>

          {selected && (
            <div className="absolute inset-x-2 bottom-8 z-40 max-h-[55%] overflow-y-auto border-t-4 border-drexel-gold bg-white p-4 shadow-xl lg:hidden">
              <PlaceDetail place={selected} groups={groups} icons={icons} onClose={() => select(null, false)} />
            </div>
          )}

          <p className="absolute right-0 bottom-0 z-30 bg-white/85 px-2 py-0.5 text-[11px] text-slate-600">
            Map data © <a className="underline" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors
          </p>
        </div>

        <aside aria-label="Places" className="lg:h-[min(74vh,46rem)] lg:min-h-[32rem] lg:overflow-y-auto lg:border lg:border-slate-200 lg:bg-white">
          {selected && (
            <div className="hidden border-b border-slate-200 border-t-4 border-t-drexel-gold p-5 lg:block">
              <PlaceDetail place={selected} groups={groups} icons={icons} onClose={() => select(null, false)} />
            </div>
          )}
          <p aria-live="polite" className="px-1 py-3 text-sm text-slate-600 lg:px-5">
            {serviceCount === 0 ? "Nothing matches. Try another word or category." : `${serviceCount} ${serviceCount === 1 ? "service" : "services"} in ${hits.length} ${hits.length === 1 ? "place" : "places"}`}
          </p>
          {Object.entries(groups).map(([gid, g]) => {
            const rows = hits.flatMap(({ place, services }) => services.filter((s) => s.group === gid).map((s) => ({ place, s })));
            if (!rows.length) return null;
            return (
              <section key={gid} aria-labelledby={`map-group-${gid}`} className="border-t border-slate-200 lg:first-of-type:border-t-0">
                <h2 id={`map-group-${gid}`} className="flex items-center gap-2 px-1 pt-4 pb-1 text-lg lg:px-5">
                  <span aria-hidden="true" className="size-3 rounded-full" style={{ background: g.color }} />
                  {g.label}
                </h2>
                <ul>
                  {rows.map(({ place, s }) => (
                    <li key={`${place.id}-${s.what}`}>
                      <button type="button" onClick={() => {
                        select(place.id);
                        if (window.matchMedia("(max-width: 1023px)").matches) mapRef.current?.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
                      }}
                        aria-current={place.id === selectedId ? "true" : undefined}
                        className="grid w-full grid-cols-[2.25rem_1fr] gap-3 px-1 py-3 text-left hover:bg-slate-50 aria-[current=true]:bg-drexel-gold/15 lg:px-5">
                        <span className="grid size-9 place-items-center rounded-full text-white" style={{ background: g.color }}>
                          <Icon markup={icons[s.icon] ?? ""} className="size-[1.1rem]" />
                        </span>
                        <span>
                          <span className="block font-semibold text-drexel-navy">{s.what}</span>
                          <span className="block text-sm text-slate-600">{[place.short !== s.what ? place.short : "", s.where].filter(Boolean).join(", ")}. {s.note}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </aside>
      </div>
    </div>
  );
}

function MapButton({ label, d, onClick }: { label: string; d: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className="grid size-11 place-items-center text-drexel-navy not-last:border-b not-last:border-slate-200 hover:bg-slate-100">
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" className="size-5"><path d={d} /></svg>
    </button>
  );
}

function PlaceDetail({ place, groups, icons, onClose }: {
  place: MapPlace; groups: CampusMapData["groups"]; icons: CampusMapData["icons"]; onClose: () => void;
}) {
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}&travelmode=walking`;
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl">{place.name}</h2>
          <p className="mt-1 text-sm text-slate-600">{place.addr}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={`Close ${place.name}`} className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center text-slate-600 hover:text-drexel-navy">
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" className="size-5"><path d="m5 5 10 10M15 5 5 15" /></svg>
        </button>
      </div>
      <ul className="mt-3 space-y-3">
        {place.services.map((s) => (
          <li key={s.what} className="grid grid-cols-[1.75rem_1fr] gap-3">
            <span className="mt-0.5 grid size-7 place-items-center rounded-full text-white" style={{ background: groups[s.group]?.color }}>
              <Icon markup={icons[s.icon] ?? ""} className="size-3.5" />
            </span>
            <span className="text-sm">
              <span className="block font-semibold text-drexel-navy">{s.what}{s.where && <span className="font-normal text-slate-600"> · {s.where}</span>}</span>
              <span className="block text-slate-700">{s.note}</span>
              <a href={s.url} className="mt-0.5 inline-flex min-h-8 items-center font-semibold text-drexel-blue underline underline-offset-2 hover:text-drexel-navy">
                More about {s.what}<span className="sr-only"> (Drexel website)</span>
              </a>
            </span>
          </li>
        ))}
      </ul>
      <a href={directions} className="mt-4 inline-flex min-h-11 items-center gap-2 bg-drexel-navy px-4 text-sm font-semibold text-white hover:bg-drexel-blue">
        Walking directions<span className="sr-only"> to {place.name} (Google Maps)</span>
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" className="size-4"><path d="M11 3h6v6M17 3l-8 8M8 5H4v11h11v-4" /></svg>
      </a>
    </div>
  );
}

