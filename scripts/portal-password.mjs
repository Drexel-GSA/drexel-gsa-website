// Sets up (or changes) password sign-in for this copy of the portal: npm run portal:password [-- email]
// Writes a new random password to .dev.vars, which Git ignores. Restart the site afterwards.
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const file = new URL("../.dev.vars", import.meta.url);
const example = new URL("../.dev.vars.example", import.meta.url);
let text = readFileSync(existsSync(file) ? file : example, "utf8");
const current = (key) => text.match(new RegExp(`^${key}=(.+)$`, "m"))?.[1].trim();
const email = process.argv[2] ?? current("PORTAL_LOGIN_EMAIL") ?? "admin@drexel.edu";
if (!/^[^\s@]+@[^\s@]+$/.test(email)) {
  console.error("Usage: npm run portal:password -- you@drexel.edu");
  process.exit(1);
}
const set = (key, value) => {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  text = re.test(text) ? text.replace(re, line) : `${text.trimEnd()}\n${line}\n`;
};
set("PORTAL_LOGIN_EMAIL", email);
set("PORTAL_LOGIN_PASSWORD", randomBytes(18).toString("base64url"));
set("SESSION_SECRET", current("SESSION_SECRET") ?? randomBytes(32).toString("base64url"));
set("RATE_SALT", current("RATE_SALT") ?? randomBytes(32).toString("base64url"));
writeFileSync(file, text, { mode: 0o600 });
chmodSync(file, 0o600);
console.log(`Password sign-in set for ${email}. See it with: grep PORTAL_LOGIN .dev.vars`);
console.log("The email must be on the board roster or in BOOTSTRAP_ADMINS. Restart the site to use it.");

