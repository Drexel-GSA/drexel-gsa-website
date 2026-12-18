#!/usr/bin/env node
// Copies the campus map data from the GSA Field Guide (booklet) into the site, so both use one list.
//
//   node scripts/import-campus-map.mjs "<path to GSA Booklet folder>"
//
// Reads  <booklet>/assets/map/places.json      (places and services; edit them in the booklet)
//        <booklet>/assets/map/ucity-osm.json   (OpenStreetMap extract; refresh with the booklet's prep_map.py)
//        <booklet>/assets/icons/*.svg          (Lucide icons, ISC licence)
// Writes web/data/campus-map/places.json, osm.json and icons.json. Commit the result.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const booklet = process.argv[2];
if (!booklet) {
  console.error('Usage: node scripts/import-campus-map.mjs "<path to GSA Booklet folder>"');
  process.exit(1);
}
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "campus-map");
const read = async (p) => JSON.parse(await readFile(path.join(booklet, p), "utf8"));

const places = await read("assets/map/places.json");
const osm = await read("assets/map/ucity-osm.json");

// Keep only what the website draws: drop the print-layout fields (label nudges, print flags).
const groups = Object.fromEntries(Object.entries(places.groups).map(([id, g]) => [id, { label: g.label, color: g.color }]));
const cleanPlaces = places.places.map((p) => ({
  id: p.id, name: p.name, short: p.short, addr: p.addr, lat: p.lat, lon: p.lon,
  services: p.services.map((s) => ({ group: s.group, icon: s.icon, what: s.what, where: s.where, note: s.note, url: s.url })),
}));
for (const p of cleanPlaces) for (const s of p.services) {
  if (!groups[s.group]) throw new Error(`${p.id}: unknown group "${s.group}"`);
  if (!/^https:\/\//.test(s.url)) throw new Error(`${p.id}: "${s.what}" needs an https link`);
}

const icons = {};
for (const name of new Set(cleanPlaces.flatMap((p) => p.services.map((s) => s.icon)))) {
  const svg = await readFile(path.join(booklet, "assets/icons", `${name}.svg`), "utf8");
  icons[name] = svg.slice(svg.indexOf(">", svg.indexOf("<svg")) + 1, svg.lastIndexOf("</svg>")).replace(/\s+/g, " ").trim();
}

await mkdir(out, { recursive: true });
await writeFile(path.join(out, "places.json"), JSON.stringify({ groups, places: cleanPlaces }, null, 2) + "\n");
await writeFile(path.join(out, "osm.json"), JSON.stringify(osm));
await writeFile(path.join(out, "icons.json"), JSON.stringify(icons, null, 2) + "\n");
console.log(`campus map: ${cleanPlaces.length} places, ${Object.keys(icons).length} icons, ${osm.buildings.length} buildings, ${osm.streets.length} streets`);

