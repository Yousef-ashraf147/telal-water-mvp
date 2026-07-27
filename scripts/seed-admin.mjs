/**
 * Creates the first ADMIN account. There is deliberately no public route that can mint one:
 * `role` is declared `input: false` in the Better Auth config, so it cannot be set from any
 * request body. Elevation happens here, server-side, or by an existing Admin.
 *
 *   npm run seed:admin -- --email you@example.com --name "Your Name"
 *
 * The password is read from ADMIN_PASSWORD so it never appears in argv or shell history:
 *
 *   ADMIN_PASSWORD='...' npm run seed:admin -- --email you@example.com --name "Your Name"
 *
 * Idempotent: re-running promotes and re-enables the existing account rather than duplicating.
 */
import { MongoClient } from "mongodb";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";

const arg = (flag) => {
  const i = process.argv.indexOf(flag);
  return i > -1 ? process.argv[i + 1] : undefined;
};

const email = (arg("--email") || "").trim().toLowerCase();
const name = arg("--name") || "Telal Admin";
const password = process.env.ADMIN_PASSWORD;
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "telal_water";

if (!uri) { console.error("MONGODB_URI is not set."); process.exit(1); }
if (!email || !email.includes("@")) { console.error("Pass a valid --email."); process.exit(1); }
if (!password || password.length < 12) {
  console.error("Set ADMIN_PASSWORD to at least 12 characters:");
  console.error("  ADMIN_PASSWORD='...' npm run seed:admin -- --email you@example.com --name \"Your Name\"");
  process.exit(1);
}

const client = new MongoClient(uri, { maxPoolSize: 2 });

try {
  await client.connect();
  const db = client.db(dbName);
  const users = db.collection("users");

  // Match both fields: an account created before the normalizing hook existed has no
  // emailNormalized, and checking only that field would report it as missing.
  const existing = await users.findOne({ $or: [{ emailNormalized: email }, { email }] });

  if (!existing) {
    // Route creation through Better Auth so the credential is hashed exactly the way the
    // sign-in endpoint will later verify it. Writing a hash by hand here would silently
    // produce an account that can never log in.
    const auth = betterAuth({
      database: mongodbAdapter(db, { usePlural: true }),
      secret: process.env.BETTER_AUTH_SECRET || "seed-only-not-used-for-sessions",
      emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: false },
      user: {
        additionalFields: {
          role: { type: "string", required: false, defaultValue: "CUSTOMER", input: false },
          status: { type: "string", required: false, defaultValue: "ACTIVE", input: false },
          emailNormalized: { type: "string", required: false, input: false },
          phone: { type: "string", required: false, input: true },
          locale: { type: "string", required: false, defaultValue: "ar", input: true },
        },
      },
      // Must mirror app/lib/auth.ts. Without it the account is written with no
      // emailNormalized, and every lookup keyed on that field misses.
      databaseHooks: {
        user: {
          create: {
            before: async (user) => ({
              data: { ...user, emailNormalized: user.email?.trim().toLowerCase() },
            }),
          },
        },
      },
    });

    await auth.api.signUpEmail({ body: { email, password, name } });
    console.log(`  created account for ${email}`);
  } else {
    console.log(`  account already exists for ${email}`);
  }

  // Elevate. Done directly because `role` is not settable through the auth API by design.
  // Matched on either field so accounts written before the normalizing hook existed still heal.
  const res = await users.findOneAndUpdate(
    { $or: [{ emailNormalized: email }, { email }] },
    {
      $set: {
        role: "ADMIN",
        status: "ACTIVE",
        emailNormalized: email,
        emailVerified: true,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );

  if (!res) throw new Error("User was created but could not be found for elevation.");

  console.log(`  role=${res.role} status=${res.status}`);
  const admins = await users.countDocuments({ role: "ADMIN", status: "ACTIVE" });
  console.log(`\nActive admins: ${admins}`);
  console.log("Done. Sign in at /ar/login");
} catch (error) {
  console.error(`\nAdmin seed failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.close();
}
