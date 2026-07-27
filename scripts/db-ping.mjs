/**
 * Connection check. Run this first - it is the cheapest way to confirm the URI, the database
 * user and Atlas Network Access are all correct before creating anything.
 *
 *   npm run db:ping
 *
 * The connection string is never printed, only the host it resolves to.
 */
import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "telal_water";

if (!uri) {
  console.error("MONGODB_URI is not set.");
  console.error("Add it to .env.local (that file is gitignored), then re-run:");
  console.error('  MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority');
  console.error("  MONGODB_DB=telal_water");
  process.exit(1);
}

// Show where we are connecting without revealing credentials.
const host = uri.replace(/^mongodb(\+srv)?:\/\/[^@]*@/, "").replace(/[/?].*$/, "");
console.log(`Connecting to ${host} (database: ${dbName}) ...`);

const started = Date.now();
const client = new MongoClient(uri, { maxPoolSize: 2, serverSelectionTimeoutMS: 10000 });

try {
  await client.connect();
  const admin = client.db(dbName).admin();
  const info = await admin.serverStatus().catch(() => null);
  await client.db(dbName).command({ ping: 1 });

  const cols = await client.db(dbName).listCollections({}, { nameOnly: true }).toArray();

  console.log(`\n  Connected in ${Date.now() - started} ms`);
  if (info?.version) console.log(`  Server version: ${info.version}`);
  console.log(`  Collections in "${dbName}": ${cols.length ? cols.map((c) => c.name).join(", ") : "(none yet)"}`);
  console.log(`\nConnection is good. Next: npm run db:setup`);
} catch (error) {
  console.error(`\nConnection failed: ${error.message}`);
  if (/authentication failed|bad auth/i.test(error.message)) {
    console.error("  -> Wrong database username or password. Note the password must be URL-encoded");
    console.error("     if it contains @ : / ? # [ ] or %.");
  } else if (/querySrv|ENOTFOUND/i.test(error.message)) {
    console.error("  -> Cluster hostname could not be resolved. Check the host part of the URI.");
  } else if (/timed out|ETIMEDOUT|ServerSelection/i.test(error.message)) {
    console.error("  -> Reachability problem. In Atlas, check Network Access allows your IP.");
    console.error("     Cloudflare Workers have no fixed egress IPs, so production needs 0.0.0.0/0.");
  }
  process.exitCode = 1;
} finally {
  await client.close();
}
