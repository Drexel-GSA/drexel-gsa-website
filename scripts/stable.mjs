// The stable local site: what people use at http://localhost:8788 while code is being changed.
// It runs from a snapshot in .stable/current, so edits in the repo never reach it until they are promoted.
// Code is worked on in the workbench (npm run dev:work, http://localhost:8790) instead.
//
//   npm run stable:promote      run every check, snapshot the code, back up the data, migrate, switch, check it answers
//   npm run stable:promote -- --skip-e2e   the same without the end-to-end run (only for changes to text or styles)
//   npm run stable:start        serve the current snapshot on 8788 (what the gsa-full tmux session runs)
//   npm run stable:rollback     go back to the snapshot before; add --data to also put back the data from before it
//   npm run stable:status       which snapshot is live, and the ones kept
//   npm run stable:restart      restart the current snapshot (after changing .stable/online.vars)
//
// Online settings: .stable/online.vars (KEY=value lines, git-ignored) is read only by the stable site, for example
// ACCESS_TEAM_DOMAIN and ACCESS_AUD when it is reachable through a tunnel. With those set, every request needs a
// Cloudflare Access sign-in, localhost included; the workbench and the tests never see them.
//
// If any check fails, nothing changes. If the new snapshot doesn't answer, the previous one comes back by itself.
// Data: .wrangler/state (the real local data, synced to the real Notion calendar). Backups: .stable/backups.
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const wrangler = join(root, "node_modules/wrangler/bin/wrangler.js");
const home = join(root, ".stable");
const releases = join(home, "releases");
const backups = join(home, "backups");
const current = join(home, "current");
const state = join(root, ".wrangler/state");
const PORT = process.env.STABLE_PORT ?? "8788";
const SESSION = "gsa-full";
const KEEP = 5;
const say = (m) => console.log(`\n▸ ${m}`);
const fail = (m) => (console.error(`\n✖ ${m}`), process.exit(1));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const live = () => (existsSync(current) ? readlinkSync(current).split("/").pop() : null);
const list = (dir) => (existsSync(dir) ? readdirSync(dir).sort() : []);

/** Runs a command and resolves with its exit code and output (shown only when it fails). */
function run(cmd, args, { env = {}, cwd = root, label = cmd } = {}) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, shell: process.platform === "win32" });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => resolve({ code, out, label }));
  });
}

// The servers run without wrangler's one-key shortcuts ([t] would open a public tunnel), so stray keystrokes can't do anything.
const QUIET = "--show-interactive-dev-session=false";

async function answers(port, tries = 90) {
  for (let i = 0; i < tries; i++) {
    const page = await fetch(`http://localhost:${port}/portal/`).then((r) => r.status).catch(() => 0);
    const apiStatus = await fetch(`http://localhost:${port}/api/portal/me`).then((r) => r.status).catch(() => 0);
    if (page === 200 && apiStatus > 0 && apiStatus < 500) return true;
    await sleep(1000);
  }
  return false;
}

/** Points .stable/current at a snapshot in one step, so the switch is never half done. */
function point(name) {
  const tmp = join(home, "current.next");
  rmSync(tmp, { force: true });
  symlinkSync(join("releases", name), tmp);
  renameSync(tmp, current);
}

const SHELLS = new Set(["bash", "zsh", "sh", "fish"]);
const paneCommand = () => spawnSync("tmux", ["display", "-p", "-t", SESSION, "#{pane_current_command}"]).stdout?.toString().trim() ?? "";

/**
 * Restarts the stable site in its tmux session (or starts the session). It types the start command only once the
 * session is back at its shell prompt, so no keystroke ever reaches a server that is still shutting down.
 */
async function restart() {
  const has = spawnSync("tmux", ["has-session", "-t", SESSION]).status === 0;
  if (has) {
    for (let i = 0; i < 60 && !SHELLS.has(paneCommand()); i++) {
      if (i % 20 === 0) spawnSync("tmux", ["send-keys", "-t", SESSION, "C-c"]);
      await sleep(500);
    }
    if (!SHELLS.has(paneCommand())) fail(`The ${SESSION} tmux session didn't stop (it is running ${paneCommand()}). Stop it by hand, then run: npm run stable:start`);
  } else {
    spawnSync("tmux", ["new-session", "-d", "-s", SESSION, "-c", root]);
  }
  spawnSync("tmux", ["send-keys", "-t", SESSION, `cd '${root.replace(/'/g, "'\\''")}' && npm run stable:start`, "Enter"]);
}

function prune() {
  const keep = new Set([live()]);
  for (const dir of [releases, backups]) {
    const all = list(dir);
    for (const name of all.slice(0, Math.max(0, all.length - KEEP))) if (!keep.has(name)) rmSync(join(dir, name), { recursive: true, force: true });
  }
}

async function promote() {
  const skipE2e = process.argv.includes("--skip-e2e");
  say("Checks: typecheck, lint, unit tests and the build, side by side");
  const results = await Promise.all([
    run("npm", ["run", "typecheck"], { label: "typecheck" }),
    run("npm", ["run", "lint"], { label: "lint" }),
    run("npm", ["test"], { label: "unit tests" }),
    run("npm", ["run", "build"], { env: { NEXT_PUBLIC_REQUESTS_ENABLED: "true" }, label: "build" }),
  ]);
  for (const r of results) {
    if (r.code !== 0) fail(`${r.label} failed, so the stable site was left as it is.\n${r.out.split("\n").slice(-30).join("\n")}`);
    console.log(`  ✔ ${r.label}`);
  }

  if (!skipE2e) {
    say("End-to-end run on a throwaway copy (Notion off)");
    const tmpState = join(home, "e2e-state");
    rmSync(tmpState, { recursive: true, force: true });
    const m = await run(process.execPath, [wrangler, "d1", "migrations", "apply", "gsa-portal", "--local", "--config", "server/wrangler.local.toml", "--persist-to", tmpState], { env: { CI: "1" } });
    if (m.code !== 0) fail(`Migrations failed on a fresh database.\n${m.out}`);
    const server = spawn(process.execPath, [wrangler, "pages", "dev", "web/out", "--port", "8799", "--inspector-port", "9333", "--compatibility-date=2026-12-01", "--d1", "DB=gsa-portal-local", "--r2", "TRAINING=gsa-training", "--persist-to", tmpState, "--binding", "NOTION_CALENDAR_SOURCE=", "--binding", "NOTION_DOCS_SOURCE=", QUIET], { cwd: root, stdio: "ignore" });
    let e2e;
    try {
      if (!(await answers(8799))) fail("The throwaway site didn't start for the end-to-end run.");
      e2e = await run(process.execPath, ["server/test/e2e.mjs"], { env: { E2E_BASE: "http://localhost:8799" }, label: "end-to-end" });
    } finally {
      server.kill();
      rmSync(tmpState, { recursive: true, force: true });
    }
    const summary = e2e.out.trim().split("\n").pop();
    if (e2e.code !== 0) fail(`The end-to-end run failed (${summary}), so the stable site was left as it is.\n${e2e.out.split("\n").filter((l) => l.startsWith("✖") || l.startsWith("  ")).join("\n")}`);
    console.log(`  ✔ end-to-end: ${summary}`);
  }

  const name = new Date().toISOString().replace(/[:.]/g, "-").replace(/-\d{3}Z$/, "Z");
  const dir = join(releases, name);
  say(`Snapshot ${name}`);
  mkdirSync(dir, { recursive: true });
  cpSync(join(root, "web/out"), join(dir, "out"), { recursive: true });
  cpSync(join(root, "functions"), join(dir, "functions"), { recursive: true });
  cpSync(join(root, "server"), join(dir, "server"), { recursive: true, filter: (src) => !src.includes(`${join(root, "server", "test")}`) });
  // The functions use the shared rules in web/components/portal and web/lib.
  for (const sub of ["web/components/portal", "web/lib"]) cpSync(join(root, sub), join(dir, sub), { recursive: true });
  if (existsSync(join(root, ".dev.vars"))) symlinkSync(join(root, ".dev.vars"), join(dir, ".dev.vars"));
  const commit = spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root }).stdout?.toString().trim();
  const dirty = spawnSync("git", ["status", "--porcelain"], { cwd: root }).stdout?.toString().trim() ? " plus uncommitted changes" : "";
  writeFileSync(join(dir, "SNAPSHOT.txt"), `Promoted ${new Date().toString()}\nFrom commit ${commit}${dirty}\nChecks: typecheck, lint, unit tests, build${skipE2e ? "" : ", end-to-end"}\n`);

  say("Backing up the stable data");
  mkdirSync(backups, { recursive: true });
  if (existsSync(state)) cpSync(state, join(backups, name), { recursive: true });

  say("Applying database changes to the stable data");
  const mig = await run(process.execPath, [wrangler, "d1", "migrations", "apply", "gsa-portal", "--local", "--config", join(dir, "server/wrangler.local.toml"), "--persist-to", state], { env: { CI: "1" } });
  if (mig.code !== 0) fail(`The database change failed; the data backup is in .stable/backups/${name}. The stable site still runs the old snapshot.\n${mig.out}`);

  const before = live();
  say("Switching the stable site to the new snapshot");
  point(name);
  await restart();
  if (!(await answers(PORT))) {
    if (before) {
      console.error("The new snapshot didn't answer, so the one before is back.");
      point(before);
      await restart();
    }
    fail(`The stable site didn't come back on ${PORT}. Look at the ${SESSION} tmux session.`);
  }
  prune();
  console.log(`\n✔ Stable site on http://localhost:${PORT}/portal/ now runs ${name}.`);
}

async function rollback() {
  const all = list(releases);
  const now = live();
  const i = all.indexOf(now);
  if (i <= 0) fail("There is no earlier snapshot to go back to.");
  const prev = all[i - 1];
  if (process.argv.includes("--data")) {
    const b = join(backups, now);
    if (!existsSync(b)) fail(`No data backup was kept for ${now}.`);
    const aside = join(backups, `${new Date().toISOString().replace(/[:.]/g, "-")}-before-rollback`);
    say(`Putting back the data from before ${now} (today's data is kept in ${aside})`);
    spawnSync("tmux", ["send-keys", "-t", SESSION, "C-c"]);
    await sleep(2000);
    cpSync(state, aside, { recursive: true });
    rmSync(state, { recursive: true, force: true });
    cpSync(b, state, { recursive: true });
  }
  say(`Going back to ${prev}`);
  point(prev);
  await restart();
  if (!(await answers(PORT))) fail(`The stable site didn't come back on ${PORT}. Look at the ${SESSION} tmux session.`);
  console.log(`\n✔ Stable site runs ${prev}.`);
}

/** KEY=value lines from .stable/online.vars, as --binding arguments. */
function onlineVars() {
  const file = join(home, "online.vars");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^[A-Z][A-Z0-9_]*=/.test(l))
    .flatMap((l) => ["--binding", l]);
}

function start() {
  if (!existsSync(current)) fail("There is no stable snapshot yet. Run: npm run stable:promote");
  const dir = join(home, readlinkSync(current));
  const online = onlineVars();
  console.log(`Stable site: snapshot ${live()} on http://localhost:${PORT}/portal/${online.length ? ` (with ${online.length / 2} online settings: sign in through Cloudflare Access)` : ""}`);
  const child = spawn(process.execPath, [wrangler, "pages", "dev", "out", "--port", PORT, "--compatibility-date=2026-12-01", "--d1", "DB=gsa-portal-local", "--r2", "TRAINING=gsa-training", "--persist-to", state, QUIET, ...online], { cwd: dir, stdio: "inherit" });
  child.on("exit", (code) => process.exit(code ?? 0));
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
}

function status() {
  const now = live();
  console.log(`Live: ${now ?? "none yet"}`);
  for (const r of list(releases)) console.log(`${r === now ? "→" : " "} ${r}${existsSync(join(backups, r)) ? "  (data backed up before it)" : ""}`);
}

const cmd = process.argv[2];
if (cmd === "promote") await promote();
else if (cmd === "rollback") await rollback();
else if (cmd === "start") start();
else if (cmd === "status") status();
else if (cmd === "restart") {
  await restart();
  if (!(await answers(PORT))) fail(`The stable site didn't come back on ${PORT}. Look at the ${SESSION} tmux session.`);
  console.log(`✔ Stable site restarted (${live()}).`);
}
else fail("Use: promote, start, restart, rollback or status.");
