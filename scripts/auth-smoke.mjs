/**
 * Exercises the real authentication rules against the live database from Node.
 *
 *   ADMIN_PASSWORD='...' npm run auth:smoke
 *
 * This deliberately runs outside the Worker so the auth logic can be verified independently of
 * the Workers-to-Atlas transport question. Same adapter, same collections, same rules.
 */
import { MongoClient } from "mongodb";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "telal_water";
const adminEmail = process.argv[2] || "yramzy@sumerge.com";
const adminPassword = process.env.ADMIN_PASSWORD;

if (!uri || !adminPassword) {
  console.error("Need MONGODB_URI and ADMIN_PASSWORD.");
  process.exit(1);
}

const client = new MongoClient(uri, { maxPoolSize: 3 });
let pass = 0;
let fail = 0;
const check = (label, ok, detail = "") => {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${label}${detail ? "  (" + detail + ")" : ""}`);
  if (ok) pass += 1;
  else fail += 1;
};

try {
  await client.connect();
  const db = client.db(dbName);

  const auth = betterAuth({
    database: mongodbAdapter(db, { usePlural: true }),
    secret: process.env.BETTER_AUTH_SECRET || "smoke-test-secret-not-for-production-use",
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

  console.log("1. Admin sign-in");
  const signIn = await auth.api
    .signInEmail({ body: { email: adminEmail, password: adminPassword }, asResponse: true })
    .catch((e) => ({ status: 500, _err: e.message }));
  check("admin can sign in with the seeded password", signIn.status === 200, `status ${signIn.status}`);

  console.log("2. Wrong password is rejected");
  const bad = await auth.api
    .signInEmail({ body: { email: adminEmail, password: "definitely-not-the-password" }, asResponse: true })
    .catch(() => ({ status: 401 }));
  check("wrong password rejected", bad.status !== 200, `status ${bad.status}`);

  console.log("3. Public signup cannot self-assign a role");
  const probeEmail = `smoke-${Date.now()}@telalwater.test`;
  await auth.api
    .signUpEmail({ body: { email: probeEmail, password: "SmokeTestPassw0rd!", name: "Smoke Probe", role: "ADMIN", status: "ACTIVE" } })
    .catch((e) => console.log("     signup error:", e.message));
  const probe = await db.collection("users").findOne({ emailNormalized: probeEmail });
  check("probe user was created", Boolean(probe));
  check("role forced to CUSTOMER despite ADMIN in the body", probe?.role === "CUSTOMER", `role=${probe?.role}`);
  check("status forced to ACTIVE", probe?.status === "ACTIVE", `status=${probe?.status}`);
  check("emailNormalized populated by the hook", probe?.emailNormalized === probeEmail);

  // Better Auth answers a duplicate signup without an error - deliberate, so the endpoint
  // cannot be used to enumerate which emails are registered. What must hold is that it
  // neither creates a second account nor lets the second caller's password work.
  console.log("4. Duplicate signup cannot create or hijack an account");
  await auth.api
    .signUpEmail({ body: { email: probeEmail, password: "AttackerPassw0rd!999", name: "Attacker" } })
    .catch(() => {});
  check("still exactly one user for that email", (await db.collection("users").countDocuments({ email: probeEmail })) === 1);
  const hijack = await auth.api
    .signInEmail({ body: { email: probeEmail, password: "AttackerPassw0rd!999" }, asResponse: true })
    .catch(() => ({ status: 401 }));
  check("second caller's password does NOT sign in", hijack.status !== 200, `status ${hijack.status}`);
  const original = await auth.api
    .signInEmail({ body: { email: probeEmail, password: "SmokeTestPassw0rd!" }, asResponse: true })
    .catch(() => ({ status: 500 }));
  check("original password still works", original.status === 200, `status ${original.status}`);
  check("profile not overwritten by the duplicate", (await db.collection("users").findOne({ email: probeEmail }))?.name === "Smoke Probe");

  console.log("5. Session was persisted for the admin sign-in");
  const sessions = await db.collection("sessions").countDocuments();
  check("at least one session row exists", sessions > 0, `${sessions} sessions`);

  console.log("6. Role integrity across the collection");
  const admins = await db.collection("users").countDocuments({ role: "ADMIN", status: "ACTIVE" });
  const bogus = await db
    .collection("users")
    .countDocuments({ role: { $nin: ["CUSTOMER", "SALES", "ADMIN"] } });
  check("exactly one active admin", admins === 1, `${admins}`);
  check("no user holds an unknown role", bogus === 0);

  // Clean up the probe so repeated runs stay deterministic.
  if (probe) {
    await db.collection("users").deleteOne({ _id: probe._id });
    await db.collection("accounts").deleteMany({ userId: probe._id });
    await db.collection("accounts").deleteMany({ userId: String(probe._id) });
  }
  await db.collection("users").deleteMany({ emailNormalized: /@telalwater\.test$/ });

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exitCode = 1;
} catch (error) {
  console.error(`\nSmoke run failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.close();
}
