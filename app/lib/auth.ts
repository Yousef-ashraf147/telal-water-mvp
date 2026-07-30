import { betterAuth } from "better-auth";
import type { Db } from "mongodb";
import { getDb } from "@/app/lib/mongo";

export const ROLES = ["CUSTOMER", "SALES", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const USER_STATUSES = ["ACTIVE", "DISABLED"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

const SEVEN_DAYS = 60 * 60 * 24 * 7;
const ONE_DAY = 60 * 60 * 24;

/**
 * The config lives in its own function so `Auth` is inferred from the real options object.
 * Annotating with the bare `ReturnType<typeof betterAuth>` would erase the additionalFields
 * generic, and every caller would lose `user.role` / `user.status` from the session type.
 */
async function createAuth(db: Db) {
  // Dynamic for the same reason as the driver itself: @better-auth/mongo-adapter has a static
  // `from "mongodb"`, which drags the CJS URL-parser chain into the startup module graph and
  // breaks the workerd dev server before it can serve a single request.
  const { mongodbAdapter } = await import("better-auth/adapters/mongodb");

  const requireEmailVerification =
    String(process.env.REQUIRE_EMAIL_VERIFICATION) === "true";

  return betterAuth({
    // `usePlural` maps Better Auth's singular model names onto the collections created by
    // scripts/db-setup.mjs: user -> users, session -> sessions, account -> accounts,
    // verification -> verifications.
    database: mongodbAdapter(db, { usePlural: true }),

    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL,
    trustedOrigins: (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean),

    emailAndPassword: {
      enabled: true,
      // Controlled by a deployment flag so the email domain can be verified before enforcement.
      requireEmailVerification,
      minPasswordLength: 8,
      autoSignIn: true,

      // Changing a password must invalidate sessions elsewhere — that is the whole point of
      // resetting one after a suspected compromise.
      revokeSessionsOnPasswordReset: true,

      sendResetPassword: async ({ user, url }) => {
        const job = {
          kind: "auth" as const,
          template: "password-reset" as const,
          to: user.email,
          name: user.name,
          url,
          locale: (user as { locale?: string }).locale === "en" ? "en" : "ar",
        } as const;
        const { deliverNotificationJob, enqueueNotificationJobs } =
          await import("@/app/lib/notification-queue");
        if (!(await enqueueNotificationJobs([job]))) {
          await deliverNotificationJob(job);
        }
      },
    },

    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, url }) => {
        const job = {
          kind: "auth" as const,
          template: "verify-email" as const,
          to: user.email,
          name: user.name,
          url,
          locale: (user as { locale?: string }).locale === "en" ? "en" : "ar",
        } as const;
        const { deliverNotificationJob, enqueueNotificationJobs } =
          await import("@/app/lib/notification-queue");
        if (!(await enqueueNotificationJobs([job]))) {
          await deliverNotificationJob(job);
        }
      },
    },

    user: {
      additionalFields: {
        // `input: false` is the security boundary: these can never be set from a signup or
        // profile request body, only by server code. Public signup therefore always
        // produces an ACTIVE CUSTOMER regardless of what the browser sends.
        role: { type: "string", required: false, defaultValue: "CUSTOMER", input: false },
        status: { type: "string", required: false, defaultValue: "ACTIVE", input: false },
        emailNormalized: { type: "string", required: false, input: false },
        phone: { type: "string", required: false, input: true },
        locale: { type: "string", required: false, defaultValue: "ar", input: true },
      },
    },

    session: {
      expiresIn: SEVEN_DAYS,
      // Rolling: a session older than a day is refreshed on use, so active users stay signed in.
      updateAge: ONE_DAY,
      storeSessionInDatabase: true,
    },

    // Counters live in MongoDB, not isolate memory - Workers isolates are short-lived and
    // per-colo, so in-memory limits would reset constantly and enforce almost nothing.
    rateLimit: {
      // Cloudflare's edge limits and Better Auth's persistent limits remain active in
      // production. Disabling this locally prevents repeated UI/smoke tests from locking the
      // shared localhost identity out of every authentication endpoint.
      enabled: import.meta.env.PROD,
      storage: "database",
      // The Mongo adapter is configured with usePlural, so provide the singular model name.
      // Passing "auth_rate_limits" created an unintended "auth_rate_limitss" collection.
      modelName: "auth_rate_limit",
      window: 60,
      max: 30,
    },

    advanced: {
      cookiePrefix: "telal",
      useSecureCookies: process.env.NODE_ENV === "production",
      // Cloudflare replaces this header at the edge with the real connecting client IP.
      // Better Auth uses it for per-client database rate limits and session audit metadata.
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"],
      },
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
      },
    },

    databaseHooks: {
      user: {
        create: {
          // Keep a normalized copy for the unique index and for case-insensitive lookup.
          before: async (user) => ({
            data: { ...user, emailNormalized: user.email?.trim().toLowerCase() },
          }),
        },
      },
    },
  });
}

export type Auth = Awaited<ReturnType<typeof createAuth>>;

/**
 * Built per request, deliberately NOT cached at module scope.
 *
 * A cached instance holds the `Db` it was created with, and therefore a socket belonging to
 * whichever request happened to build it first. Workers refuse to run that I/O on behalf of a
 * later request, so the second request on a warm isolate hangs until the runtime kills it.
 * Caching here bought one connection and cost every subsequent sign-in. See app/lib/mongo.ts.
 */
export async function getAuth(): Promise<Auth> {
  return createAuth(await getDb());
}
