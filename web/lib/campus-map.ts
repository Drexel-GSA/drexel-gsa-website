// Campus map data and drawing, shared by /campus-map/ and its base layer (/campus-map/base.svg).
// The place list comes from the GSA Field Guide (see scripts/import-campus-map.mjs); streets and
// buildings are an OpenStreetMap extract. Map data © OpenStreetMap contributors (ODbL).
import placesData from "@/data/campus-map/places.json";
import icons from "@/data/campus-map/icons.json";

export type MapGroup = { label: string; color: string };
export type MapService = { group: string; icon: string; what: string; where: string; note: string; url: string };
export type MapPlace = {
  id: string; name: string; short: string; addr: string; lat: number; lon: number;
  services: MapService[];
  /** Position on the base layer, in map units. */
  x: number; y: number;
};
export type CampusMapData = {
  width: number; height: number;
  groups: Record<string, MapGroup>;
  places: MapPlace[];
  icons: Record<string, string>;
  /** Starting view: the places with some room around them. */
  home: { x: number; y: number; w: number; h: number };
};

// Equirectangular projection over the extract's box, scaled so the map keeps its true shape.
const SOUTH = 39.9505, WEST = -75.2, NORTH = 39.961, EAST = -75.1795;
const KX = 64000; // map units per degree of longitude
const KY = KX / Math.cos((((SOUTH + NORTH) / 2) * Math.PI) / 180);
export const MAP_WIDTH = Math.round((EAST - WEST) * KX);
export const MAP_HEIGHT = Math.round((NORTH - SOUTH) * KY);
export const project = (lat: number, lon: number) => ({ x: (lon - WEST) * KX, y: (NORTH - lat) * KY });

// Site palette for the categories. The booklet's colours, with "Grad life" in Drexel navy.
const GROUP_COLORS: Record<string, string> = {
  gsa: "#07294d", food: "#a8650f", print: "#1f6fa8", health: "#b8391f", career: "#4f7a1f", transit: "#3d4a56",
};

export function campusMapData(): CampusMapData {
  const groups = Object.fromEntries(
    Object.entries(placesData.groups).map(([id, g]) => [id, { label: g.label, color: GROUP_COLORS[id] ?? g.color }]),
  );
  const places = placesData.places.map((p) => ({ ...p, ...project(p.lat, p.lon) }));
  // Frame the campus places; 30th Street Station sits far east, so it can stay just off screen.
  const core = places.filter((p) => p.id !== "30th");
  const xs = core.map((p) => p.x), ys = core.map((p) => p.y);
  const pad = 90;
  const x = Math.min(...xs) - pad, y = Math.min(...ys) - pad;
  return {
    width: MAP_WIDTH, height: MAP_HEIGHT, groups, places, icons,
    home: { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y },
  };
}

// ---------------------------------------------------------------- base layer (static SVG)
type Pt = [number, number];
type Osm = {
  buildings: { d: number; p: Pt[] }[];
  streets: { k: string; n: string; p: Pt[] }[];
  rail: { k: string; tunnel: boolean; p: Pt[] }[];
  parks: { p: Pt[] }[];
};

const f = (n: number) => n.toFixed(1);
function pathOf(pts: Pt[], close = false) {
  const d = pts.map(([lat, lon], i) => {
    const { x, y } = project(lat, lon);
    return `${i ? "L" : "M"}${f(x)},${f(y)}`;
  }).join("");
  return close ? d + "Z" : d;
}

const ROAD: Record<string, number> = { primary: 12, secondary: 10, tertiary: 9, residential: 7, unclassified: 7, pedestrian: 5, footway: 1.4 };
const LABELLED = new Set(["primary", "secondary", "tertiary", "residential", "unclassified"]);

export function shortStreetName(name: string) {
  return name
    .replace(/^(Lower )?(North |South )/, "")
    .replace("John F. Kennedy Boulevard", "JFK Blvd")
    .replace(/ Street$/, " St").replace(/ Avenue$/, " Ave").replace(/ Boulevard$/, " Blvd")
    .toUpperCase();
}

type XY = { x: number; y: number };

/** OpenStreetMap splits a street into many short ways; join the ones that meet end to end. */
function chains(lines: Pt[][]): XY[][] {
  const key = ([lat, lon]: Pt) => `${lat},${lon}`;
  const left = lines.map((l) => [...l]);
  const out: XY[][] = [];
  while (left.length) {
    let line = left.pop()!;
    for (let grown = true; grown;) {
      grown = false;
      for (let i = 0; i < left.length; i++) {
        const o = left[i];
        const [a, b] = [key(line[0]), key(line[line.length - 1])];
        const [c, d] = [key(o[0]), key(o[o.length - 1])];
        if (b === c) line = [...line, ...o.slice(1)];
        else if (b === d) line = [...line, ...o.slice(0, -1).reverse()];
        else if (a === d) line = [...o, ...line.slice(1)];
        else if (a === c) line = [...o.slice(1).reverse(), ...line];
        else continue;
        left.splice(i, 1);
        grown = true;
        break;
      }
    }
    out.push(line.map(([lat, lon]) => project(lat, lon)));
  }
  return out;
}

function pointAt(line: XY[], cum: number[], d: number): XY {
  let i = 1;
  while (i < line.length - 1 && cum[i] < d) i++;
  const t = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
  return { x: line[i - 1].x + (line[i].x - line[i - 1].x) * t, y: line[i - 1].y + (line[i].y - line[i - 1].y) * t };
}

/** Street names along straight stretches of each street, each name repeating about every 320 map units. */
function streetLabels(osm: Osm) {
  const byName = new Map<string, Pt[][]>();
  for (const s of osm.streets) {
    if (!s.n || !LABELLED.has(s.k)) continue;
    const name = shortStreetName(s.n);
    byName.set(name, [...(byName.get(name) ?? []), s.p]);
  }
  const placed: { name: string; x: number; y: number }[] = [];
  const out: string[] = [];
  for (const [name, lines] of byName) {
    const textLen = name.length * 7 + 20;
    for (const line of chains(lines)) {
      const cum = [0];
      for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y));
      const total = cum[cum.length - 1];
      for (let d = textLen / 2 + 10; d < total - textLen / 2 - 10; d += 24) {
        const a = pointAt(line, cum, d - textLen / 2), b = pointAt(line, cum, d + textLen / 2);
        if (Math.hypot(b.x - a.x, b.y - a.y) < textLen * 0.985) continue; // bends here
        const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
        if (x < 30 || y < 16 || x > MAP_WIDTH - 30 || y > MAP_HEIGHT - 16) continue;
        if (placed.some((q) => Math.hypot(q.x - x, q.y - y) < (q.name === name ? 320 : 70))) continue;
        let angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        if (angle > 90) angle -= 180;
        if (angle <= -90) angle += 180;
        placed.push({ name, x, y });
        out.push(`<text transform="translate(${f(x)},${f(y)}) rotate(${angle.toFixed(1)})" dy="3.4">${name}</text>`);
      }
    }
  }
  return out.join("");
}

export function campusBaseSvg(osm: Osm) {
  const o: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}" width="${MAP_WIDTH}" height="${MAP_HEIGHT}">`,
    `<style>text{font:700 9.5px Arial,Helvetica,sans-serif;letter-spacing:.06em;fill:#5f6f84;text-anchor:middle;paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round}</style>`,
    `<rect width="${MAP_WIDTH}" height="${MAP_HEIGHT}" fill="#e9edf2"/>`,
  ];
  for (const p of osm.parks) o.push(`<path d="${pathOf(p.p, true)}" fill="#d3e4cc"/>`);
  for (const r of osm.rail) {
    if (r.k === "rail" && !r.tunnel) o.push(`<path d="${pathOf(r.p)}" fill="none" stroke="#b7bfca" stroke-width="1.6"/>`);
  }
  for (const k of ["footway", "pedestrian", "unclassified", "residential", "tertiary", "secondary", "primary"]) {
    for (const s of osm.streets) {
      if (s.k !== k) continue;
      o.push(`<path d="${pathOf(s.p)}" fill="none" stroke="#fff" stroke-opacity="${k === "footway" ? 0.85 : 1}" stroke-width="${ROAD[k]}" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
  }
  for (const b of osm.buildings) {
    o.push(`<path d="${pathOf(b.p, true)}" fill="${b.d ? "#b4c6dc" : "#d6dce4"}" stroke="${b.d ? "#8fa7c4" : "#c3cad4"}" stroke-width=".6"/>`);
  }
  o.push(streetLabels(osm), "</svg>");
  return o.join("");
}

