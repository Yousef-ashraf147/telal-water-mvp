import type { Db, MongoClient } from "mongodb";

/**
 * MongoDB access for the Cloudflare Workers runtime.
 *
 * IMPORTANT: the client is deliberately NOT cached across requests.
 *
 * The obvious optimisation - hold one connected client at module scope and reuse its pool - is
 * wrong on Workers. A socket opened while handling one request cannot be used while handling a
 * different one; the runtime refuses the I/O and the second request hangs until it is killed
 * with "your Worker's code had hung and would never generate a response". That failure is
 * intermittent, because it only appears once an isolate serves a second request, which makes it
 * look like a flaky database rather than a caching bug.
 *
 * So each call opens its own connection. To keep that cost to one connection per render rather
 * than one per query, a route should call `withDb` once and thread the handle through.
 */

function connectionUri(): string {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not configured");
  return uri;
}

async function connect(): Promise<MongoClient> {
  // Dynamic import: a static one pulls the driver's CJS URL-parser chain
  // (mongodb-connection-string-url -> whatwg-url -> tr46) into the startup module graph, and
  // tr46's `require("punycode/")` cannot be satisfied by workerd. See scripts/patch-tr46.mjs.
  const { MongoClient } = await import("mongodb");
  return new MongoClient(connectionUri(), {
    maxPoolSize: 1,
    // Fail fast instead of hanging a request for the driver's 30s default.
    serverSelectionTimeoutMS: 8000,
  }).connect();
}

/**
 * Runs `work` against a database handle and always closes the connection afterwards.
 * Prefer this over `getDb` so sockets are not left dangling.
 */
export async function withDb<T>(work: (db: Db) => Promise<T>): Promise<T> {
  const client = await connect();
  try {
    return await work(client.db(process.env.MONGODB_DB || "telal_water"));
  } finally {
    await client.close().catch(() => {});
  }
}

/**
 * A database handle for callers that cannot wrap their work in a callback (Better Auth needs a
 * long-lived `Db` for its adapter). The connection closes when the request ends.
 */
export async function getDb(): Promise<Db> {
  const client = await connect();
  return client.db(process.env.MONGODB_DB || "telal_water");
}

/** True when a database is configured. Lets routes degrade instead of throwing at import time. */
export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI);
}
