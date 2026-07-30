/**
 * Self-contained live Better Auth smoke test.
 *
 * It creates a temporary CUSTOMER, verifies sign-in/session/role integrity, then removes every
 * record it created. No real administrator password is required and no production user changes.
 */
import { MongoClient } from "mongodb";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "telal_water";
if (!uri) {
  console.error("Need MONGODB_URI.");
  process.exit(1);
}

const client = new MongoClient(uri, { maxPoolSize: 3 });
let passed = 0;
let failed = 0;
const check = (label, ok, detail = "") => {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${label}${detail ? `  (${detail})` : ""}`);
  if (ok) passed += 1;
  else failed += 1;
};

const probeEmail = `smoke-${Date.now()}@telalwater.test`;
const probePassword = `Smoke-${crypto.randomUUID()}-Passw0rd!`;

try {
  await client.connect();
  const db = client.db(dbName);
  await db.command({ ping: 1 });
  check("MongoDB Atlas responds", true);

  const auth = betterAuth({
    database: mongodbAdapter(db, { usePlural: true }),
    secret: process.env.BETTER_AUTH_SECRET || `smoke-${crypto.randomUUID()}`,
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

  console.log("1. Public signup and protected fields");
  await auth.api.signUpEmail({
    body: {
      email: probeEmail,
      password: probePassword,
      name: "Telal Smoke Probe",
      role: "ADMIN",
      status: "DISABLED",
      locale: "en",
    },
  });
  const probe = await db.collection("users").findOne({ emailNormalized: probeEmail });
  check("temporary user created", Boolean(probe));
  check("public role input ignored", probe?.role === "CUSTOMER", `role=${probe?.role}`);
  check("public status input ignored", probe?.status === "ACTIVE", `status=${probe?.status}`);
  check("normalized email hook ran", probe?.emailNormalized === probeEmail);

  console.log("2. Password and session behavior");
  const signIn = await auth.api.signInEmail({
    body: { email: probeEmail, password: probePassword },
    asResponse: true,
  });
  check("correct password signs in", signIn.status === 200, `status=${signIn.status}`);
  const cookie = signIn.headers.get("set-cookie")?.split(";")[0] ?? "";
  const session = cookie
    ? await auth.api.getSession({ headers: new Headers({ cookie }) })
    : null;
  check("session cookie resolves to the same user", session?.user?.email === probeEmail);

  const wrong = await auth.api
    .signInEmail({
      body: { email: probeEmail, password: "Definitely-Wrong-Passw0rd!" },
      asResponse: true,
    })
    .catch(() => ({ status: 401 }));
  check("wrong password is rejected", wrong.status !== 200, `status=${wrong.status}`);

  console.log("3. Duplicate-account protection");
  await auth.api
    .signUpEmail({
      body: {
        email: probeEmail,
        password: "Attacker-Passw0rd-999!",
        name: "Attacker",
      },
    })
    .catch(() => {});
  check(
    "duplicate signup leaves exactly one user",
    (await db.collection("users").countDocuments({ email: probeEmail })) === 1,
  );
  const hijack = await auth.api
    .signInEmail({
      body: { email: probeEmail, password: "Attacker-Passw0rd-999!" },
      asResponse: true,
    })
    .catch(() => ({ status: 401 }));
  check("duplicate caller cannot hijack password", hijack.status !== 200);

  console.log("4. Production role integrity");
  const activeAdmins = await db.collection("users").countDocuments({
    role: "ADMIN",
    status: "ACTIVE",
  });
  const invalidRoles = await db.collection("users").countDocuments({
    role: { $nin: ["CUSTOMER", "SALES", "ADMIN"] },
  });
  check("at least one active administrator exists", activeAdmins >= 1, `${activeAdmins}`);
  check("no user has an unknown role", invalidRoles === 0, `${invalidRoles}`);

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exitCode = 1;
} catch (error) {
  console.error(`\nSmoke run failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  const db = client.db(dbName);
  const probe = await db.collection("users").findOne({ emailNormalized: probeEmail }).catch(() => null);
  if (probe) {
    await db.collection("sessions").deleteMany({ userId: { $in: [probe._id, String(probe._id)] } });
    await db.collection("accounts").deleteMany({ userId: { $in: [probe._id, String(probe._id)] } });
    await db.collection("users").deleteOne({ _id: probe._id });
  }
  await client.close();
}
