// Writes public/build-info.json so Site health can show which commit is live.
// Cloudflare Pages sets CF_PAGES_COMMIT_SHA and CF_PAGES_BRANCH during builds. No secrets.
import { writeFileSync } from "node:fs";
const info = {
  commit: process.env.CF_PAGES_COMMIT_SHA ?? process.env.GITHUB_SHA ?? null,
  branch: process.env.CF_PAGES_BRANCH ?? null,
  builtAt: new Date().toISOString(),
};
writeFileSync(new URL("../public/build-info.json", import.meta.url), `${JSON.stringify(info)}\n`);
console.log(`build-info: ${info.commit ? info.commit.slice(0, 7) : "local"} ${info.builtAt}`);
