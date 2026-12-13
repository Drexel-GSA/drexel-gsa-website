import { rm } from "node:fs/promises";

// Next requires a static param even when Sanity has no published events.
const reservedEvent = new URL("../out/events/_empty/", import.meta.url);
await rm(reservedEvent, { recursive: true, force: true });
