/**
 * Grandfathers accounts created before required email verification is enabled.
 *
 * Run once immediately before deploying REQUIRE_EMAIL_VERIFICATION=true:
 *   npm run auth:prepare-verification
 *
 * New accounts still have to verify normally. The script never prints email addresses.
 */
import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "telal_water";
if (!uri) {
  console.error("MONGODB_URI is required.");
  process.exit(1);
}

const client = new MongoClient(uri, { maxPoolSize: 2 });
try {
  await client.connect();
  const now = new Date();
  const result = await client.db(dbName).collection("users").updateMany(
    { emailVerified: { $ne: true } },
    {
      $set: {
        emailVerified: true,
        verificationGrandfatheredAt: now,
        updatedAt: now,
      },
    },
  );
  console.log(`Prepared ${result.modifiedCount} existing account(s) for required email verification.`);
} finally {
  await client.close();
}
