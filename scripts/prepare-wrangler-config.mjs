/**
 * vinext 0.0.50 still emits Wrangler's retired `legacy_env` property. Wrangler 4.114 rejects
 * that generated file even though removing the property preserves the same deployment behavior.
 * Normalize build output here rather than editing generated dist files by hand.
 */
import { readFile, writeFile } from "node:fs/promises";

const configPath = new URL("../dist/server/wrangler.json", import.meta.url);
const config = JSON.parse(await readFile(configPath, "utf8"));
delete config.legacy_env;
await writeFile(configPath, `${JSON.stringify(config)}\n`, "utf8");

