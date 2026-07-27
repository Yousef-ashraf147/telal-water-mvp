/**
 * Runs on postinstall.
 *
 * `tr46` (mongodb -> mongodb-connection-string-url -> whatwg-url -> tr46) does
 * `require("punycode/")`. The trailing slash deliberately forces Node to resolve the npm
 * package instead of the deprecated builtin, but the bundler then leaves it external and
 * emits a runtime `require`, which the workerd runtime cannot satisfy. The dev server fails
 * to boot with "Calling `require` for \"punycode/\" in an environment that doesn't expose the
 * `require` function".
 *
 * Dropping the slash lets the Cloudflare Node-compat layer supply punycode instead.
 * node_modules is not committed, so this has to re-apply after every install.
 *
 * Idempotent and non-fatal: a failure here must never break `npm install`.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const TARGET = "node_modules/tr46/index.js";
const FROM = 'require("punycode/")';
const TO = 'require("punycode")';

try {
  if (!existsSync(TARGET)) process.exit(0);
  const source = readFileSync(TARGET, "utf8");
  if (!source.includes(FROM)) process.exit(0);
  writeFileSync(TARGET, source.replace(FROM, TO));
  console.log("[patch-tr46] rewrote require(\"punycode/\") for the Workers runtime");
} catch (error) {
  console.warn(`[patch-tr46] skipped: ${error.message}`);
}
