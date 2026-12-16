"use client";

import "leaflet/dist/leaflet.css";
import type * as L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNow } from "@/components/live/use-now";
import type { MapEvent, Place, PlaceCategory } from "@/lib/places";

type Filter = "all" | PlaceCategory | "events";
const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "gsa", label: "GSA spots" },
  { id: "resource", label: "Student resources" },
  { id: "events", label: "Upcoming events" },
  { id: "venue", label: "Event venues" },
];
const color: Record<PlaceCategory | "event", string> = {
  gsa: "#ffc600",
  resource: "#0c4a85",
  venue: "#6b7280",
  event: "#c2410c",
};
const CENTER: [number, number] = [39.9553, -75.1889];
const when = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

type Pin = { key: string; lat: number; lng: number; places: Place[]; events: MapEvent[] };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function popupHtml(pin: Pin) {
  const places = pin.places
    .map((p) => `<div class="cm-p"><strong>${esc(p.name)}</strong>${p.address ? `<div class="cm-a">${esc(p.address)}</div>` : ""}${p.description ? `<div>${esc(p.description)}</div>` : ""}${p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">More info ↗</a>` : ""}</div>`)
    .join("");
  const events = pin.events.length
    ? `<div class="cm-e"><div class="cm-h">Upcoming here</div>${pin.events.slice(0, 4).map((e) => `<a href="${esc(e.href)}">${esc(e.title)}</a><div class="cm-a">${e.startsAt ? esc(when.format(Date.parse(e.startsAt))) : ""}</div>`).join("")}</div>`
    : "";
  const dir = `<a class="cm-d" href="https://www.google.com/maps/dir/?api=1&destination=${pin.lat},${pin.lng}" target="_blank" rel="noopener">Directions ↗</a>`;
  return places + events + dir;
}

export function CampusMap({ places, events, builtAt }: { places: Place[]; events: MapEvent[]; builtAt: number }) {
  const now = useNow(builtAt);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const [ready, setReady] = useState(false);
  const leaflet = useRef<typeof L | null>(null);

  const upcoming = useMemo(
    () => events.filter((e) => Date.parse(e.endsAt ?? e.startsAt ?? "") >= now).sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? "")),
    [events, now],
  );

  const pins = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hit = (p: Place) => !q || [p.name, p.address ?? "", p.description ?? "", ...p.aliases].join(" ").toLowerCase().includes(q);
    const byKey = new Map<string, Pin>();
    const add = (p: Place) => {
      const key = `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
      const pin = byKey.get(key) ?? { key, lat: p.lat, lng: p.lng, places: [], events: [] };
      if (!pin.places.includes(p)) pin.places.push(p);
      byKey.set(key, pin);
      return pin;
    };
    const placeById = new Map(places.map((p) => [p.id, p]));
    if (filter !== "events") for (const p of places) if ((filter === "all" || p.category === filter) && hit(p)) add(p);
    if (filter === "all" || filter === "events") {
      for (const e of upcoming) {
        const p = placeById.get(e.placeId);
        if (!p || (q && !e.title.toLowerCase().includes(q) && !hit(p))) continue;
        add(p).events.push(e);
      }
    }
    return [...byKey.values()];
  }, [places, upcoming, filter, query]);

  // Create the map once, in the browser only.
  useEffect(() => {
    let alive = true;
    import("leaflet").then((mod) => {
      if (!alive || !box.current || map.current) return;
      const Lf = (mod.default ?? mod) as typeof L;
      leaflet.current = Lf;
      const m = Lf.map(box.current, { center: CENTER, zoom: 16, scrollWheelZoom: false, zoomControl: true });
      Lf.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(m);
      m.on("focus", () => m.scrollWheelZoom.enable());
      m.on("blur", () => m.scrollWheelZoom.disable());
      map.current = m;
      layer.current = Lf.layerGroup().addTo(m);
      setReady(true);
    });
    return () => {
      alive = false;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // Redraw pins when the filter or search changes.
  useEffect(() => {
    const Lf = leaflet.current;
    if (!ready || !Lf || !layer.current || !map.current) return;
    layer.current.clearLayers();
    markers.current.clear();
    for (const pin of pins) {
      const kind = pin.events.length && filter !== "venue" ? "event" : pin.places[0].category;
      const n = pin.places.length + pin.events.length;
      const icon = Lf.divIcon({
        className: "",
        html: `<span class="cm-pin" style="--pin:${color[kind]}">${n > 1 ? `<b>${n}</b>` : ""}</span>`,
        iconSize: [28, 28],
        iconAnchor: [14, 28],
        popupAnchor: [0, -26],
      });
      const mk = Lf.marker([pin.lat, pin.lng], { icon, title: pin.places.map((p) => p.name).join(", "), keyboard: true })
        .bindPopup(popupHtml(pin), { maxWidth: 280 })
        .addTo(layer.current);
      markers.current.set(pin.key, mk);
    }
    if (pins.length > 1) map.current.fitBounds(Lf.latLngBounds(pins.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 17 });
    else if (pins.length === 1) map.current.setView([pins[0].lat, pins[0].lng], 17);
  }, [pins, ready, filter]);

  const focus = (pin: Pin) => {
    map.current?.setView([pin.lat, pin.lng], 18, { animate: true });
    markers.current.get(pin.key)?.openPopup();
    box.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
      <div className="order-2 lg:order-1">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Show on map">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition ${filter === f.id ? "border-drexel-navy bg-drexel-navy text-white" : "border-slate-300 bg-white text-drexel-navy hover:border-drexel-navy"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <label className="mt-4 block">
          <span className="sr-only">Search places</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search: library, counseling, Creese…"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-drexel-blue focus:outline-none focus:ring-2 focus:ring-drexel-blue/30"
          />
        </label>
        <ul className="mt-4 max-h-[32rem] space-y-2 overflow-y-auto pr-1">
          {pins.length === 0 && <li className="rounded-lg bg-white p-4 text-sm text-slate-600">Nothing matches. Try another filter.</li>}
          {pins.flatMap((pin) => [
            ...pin.places.filter(() => filter !== "events").map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => focus(pin)} className="flex w-full gap-3 rounded-lg border border-slate-200 bg-white p-3 text-left transition hover:border-drexel-blue hover:shadow-sm">
                  <span aria-hidden className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ background: color[p.category] }} />
                  <span>
                    <span className="block font-semibold text-drexel-navy">{p.name}</span>
                    {p.address && <span className="block text-xs text-slate-600">{p.address}</span>}
                  </span>
                </button>
              </li>
            )),
            ...pin.events.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => focus(pin)} className="flex w-full gap-3 rounded-lg border border-orange-200 bg-orange-50 p-3 text-left transition hover:border-orange-500">
                  <span aria-hidden className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ background: color.event }} />
                  <span>
                    <span className="block font-semibold text-drexel-navy">{e.title}</span>
                    <span className="block text-xs text-slate-600">
                      {e.startsAt ? when.format(Date.parse(e.startsAt)) : ""} · {e.venue}
                    </span>
                  </span>
                </button>
              </li>
            )),
          ])}
        </ul>
      </div>
      <div className="order-1 lg:order-2">
        <div ref={box} className="campus-map h-[60vh] min-h-[22rem] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm lg:h-[38rem]" aria-label="Interactive campus map" />
        <p className="mt-2 text-xs text-slate-500">Click the map, then scroll to zoom. Pins with a number hold several places.</p>
      </div>
    </div>
  );
}
