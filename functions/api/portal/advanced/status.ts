import { json, portal } from "../../../../server/http.ts";
export const onRequestGet = portal(async () => json({ error: "Advanced status unavailable." }, 503));
