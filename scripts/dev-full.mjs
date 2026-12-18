// Runs the whole site locally the way Cloudflare Pages does: static pages + Pages Functions + a local D1 database
// and a local R2 bucket for training files.
//   npm run dev:full            build, migrate, serve on http://localhost:8788
//   npm run dev:full -- --no-build   reuse the last build (faster when only functions/ changed)
// Works on macOS, Linux and Windows. Local settings live in .dev.vars (copied from .dev.vars.example).
import { spawnSync, spawn } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const wrangler = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
const run = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, ...env } });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

if (!existsSync(new URL("../.dev.vars", import.meta.url))) {
  copyFileSync(new URL("../.dev.vars.example", import.meta.url), new URL("../.dev.vars", import.meta.url));
  console.log("Created .dev.vars from .dev.vars.example (local sign-in as admin@drexel.edu).");
}

run(process.execPath, [wrangler, "d1", "migrations", "apply", "gsa-portal", "--local", "--config", "server/wrangler.local.toml", "--persist-to", ".wrangler/state"], { CI: "1" });
if (!process.argv.includes("--no-build")) run("npm", ["run", "build"], { NEXT_PUBLIC_REQUESTS_ENABLED: "true" });

const port = process.env.PORT ?? "8788";
const child = spawn(
  process.execPath,
  [wrangler, "pages", "dev", "web/out", "--port", port, "--compatibility-date=2026-12-01", "--d1", "DB=gsa-portal-local", "--r2", "TRAINING=gsa-training", "--persist-to", ".wrangler/state"],
  { cwd: root, stdio: "inherit" },
);
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
