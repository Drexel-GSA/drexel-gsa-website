import osm from "@/data/campus-map/osm.json";
import { campusBaseSvg } from "@/lib/campus-map";

/**
 * /campus-map/base.svg : the street and building layer under the campus map pins.
 * Drawn once per build from the OpenStreetMap extract, so the map needs no tile server
 * and sends no visitor data to a third party.
 */
export const dynamic = "force-static";

export function GET() {
  return new Response(campusBaseSvg(osm as unknown as Parameters<typeof campusBaseSvg>[0]), {
    headers: { "Content-Type": "image/svg+xml; charset=utf-8" },
  });
}

