// Connects the portal to the board's team database in Notion: npm run notion:key
// Asks for the key without showing it, checks that it works, and saves it in .dev.vars, which Git ignores.
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

const file = new URL("../.dev.vars", import.meta.url);
let text = readFileSync(existsSync(file) ? file : new URL("../.dev.vars.example", import.meta.url), "utf8");
const current = (key) => text.match(new RegExp(`^${key}=(.+)$`, "m"))?.[1].trim();
const set = (key, value) => {
  const re = new RegExp(`^${key}=.*$`, "m");
  const line = `${key}=${value}`;
  text = re.test(text) ? text.replace(re, () => line) : `${text.trimEnd()}\n${line}\n`;
};

const rl = createInterface({ input: process.stdin, output: new Writable({ write: (_c, _e, done) => done() }), terminal: process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();
const ask = async (q) => {
  process.stdout.write(q);
  const { value } = await lines.next();
  process.stdout.write("\n");
  return (value ?? "").trim();
};
const source = process.argv[2] ?? current("NOTION_TEAM_SOURCE") ?? (await ask("Data source id of the team database: "));
const token = await ask("Paste the Notion key, then press Enter (it stays hidden): ");
rl.close();
if (!/^(ntn_|secret_)[A-Za-z0-9]+$/.test(token)) {
  console.error("That doesn't look like a Notion key. It starts with ntn_. Nothing was saved.");
  process.exit(1);
}
const res = await fetch(`https://api.notion.com/v1/data_sources/${encodeURIComponent(source)}/query`, {
  method: "POST",
  headers: { authorization: `Bearer ${token}`, "notion-version": "2025-09-03", "content-type": "application/json" },
  body: JSON.stringify({ page_size: 1 }),
}).catch(() => null);
if (res?.status === 401) {
  console.error("Notion didn't accept that key. Copy it again. Nothing was saved.");
  process.exit(1);
}
set("NOTION_TOKEN", token);
set("NOTION_TEAM_SOURCE", source);
writeFileSync(file, text, { mode: 0o600 });
chmodSync(file, 0o600);
console.log(
  res?.ok
    ? "Connected. Restart the site, then open Team and choose Import from Notion."
    : res
      ? "Key saved, but it can't see the team database yet. In Notion, open the database, then ••• → Connections, and add your connection."
      : "Key saved, but Notion couldn't be reached to check it.",
);

