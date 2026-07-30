/**
 * Creates every collection and index the platform needs. Safe to re-run: collections that
 * already exist are skipped, and createIndex is a no-op when the index already matches.
 *
 *   npm run db:setup
 *
 * Reads MONGODB_URI and MONGODB_DB from .env.local. The URI is never logged.
 */
import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "telal_water";

if (!uri) {
  console.error("MONGODB_URI is not set. Add it to .env.local, then re-run.");
  process.exit(1);
}

/** Collection name -> index specs. Mirrors REMAINING_IMPLEMENTATION_PLAN.md. */
const SCHEMA = {
  users: [
    // Partial, so the uniqueness rule only applies to documents that actually carry the field.
    // A plain unique index treats every missing value as null, so the second user created
    // without it would collide with the first.
    [
      { emailNormalized: 1 },
      {
        unique: true,
        name: "uniq_emailNormalized",
        partialFilterExpression: { emailNormalized: { $type: "string" } },
      },
    ],
    // Defence in depth. Better Auth already refuses to create a second account for a known
    // email, but the database should make it impossible rather than merely unlikely.
    [
      { email: 1 },
      { unique: true, name: "uniq_email", partialFilterExpression: { email: { $type: "string" } } },
    ],
    [{ role: 1, status: 1 }, { name: "role_status" }],
    [{ phone: 1 }, { name: "phone", partialFilterExpression: { phone: { $type: "string" } } }],
  ],
  sessions: [
    [{ token: 1 }, { unique: true, name: "uniq_token" }],
    [{ userId: 1 }, { name: "userId" }],
    [{ expiresAt: 1 }, { name: "ttl_expiresAt", expireAfterSeconds: 0 }],
  ],
  accounts: [
    [{ providerId: 1, accountId: 1 }, { unique: true, name: "uniq_provider_account" }],
    [{ userId: 1 }, { name: "userId" }],
  ],
  verifications: [
    [{ identifier: 1 }, { name: "identifier" }],
    [{ expiresAt: 1 }, { name: "ttl_expiresAt", expireAfterSeconds: 0 }],
  ],
  auth_rate_limits: [
    [{ key: 1 }, { unique: true, name: "uniq_key" }],
  ],
  brands: [
    [{ slug: 1 }, { unique: true, name: "uniq_slug" }],
    [{ active: 1, sortOrder: 1 }, { name: "active_sortOrder" }],
  ],
  customer_categories: [
    [{ code: 1 }, { unique: true, name: "uniq_code" }],
  ],
  products: [
    [{ slug: 1 }, { unique: true, name: "uniq_slug" }],
    [{ "variants.sku": 1 }, { unique: true, name: "uniq_variant_sku" }],
    [{ brandId: 1, active: 1, sortOrder: 1 }, { name: "brand_active_sortOrder" }],
  ],
  customer_addresses: [
    [{ userId: 1, updatedAt: -1 }, { name: "userId_updatedAt" }],
    [
      { userId: 1, isDefault: 1 },
      {
        unique: true,
        name: "uniq_default_address_per_user",
        partialFilterExpression: { isDefault: true },
      },
    ],
  ],
  orders: [
    [{ orderNumber: 1 }, { unique: true, name: "uniq_orderNumber" }],
    [{ idempotencyKey: 1 }, { unique: true, name: "uniq_idempotencyKey" }],
    [{ createdAt: -1 }, { name: "createdAt" }],
    [{ status: 1, createdAt: -1 }, { name: "status_createdAt" }],
    [{ "customerCategory.code": 1, createdAt: -1 }, { name: "category_createdAt" }],
    [{ paymentMethod: 1, createdAt: -1 }, { name: "payment_createdAt" }],
    [{ userId: 1, createdAt: -1 }, { name: "userId_createdAt" }],
    [{ "customer.phone": 1, createdAt: -1 }, { name: "phone_createdAt" }],
    [{ "customer.email": 1, createdAt: -1 }, { name: "email_createdAt" }],
    [{ "items.brandId": 1, createdAt: -1 }, { name: "itemBrand_createdAt" }],
    [{ "items.brandSlug": 1, createdAt: -1 }, { name: "itemBrandSlug_createdAt" }],
    [{ "items.sku": 1, createdAt: -1 }, { name: "itemSku_createdAt" }],
    [{ "delivery.city": 1, createdAt: -1 }, { name: "city_createdAt" }],
    [{ "delivery.district": 1, createdAt: -1 }, { name: "district_createdAt" }],
    [{ "notifications.email.status": 1, createdAt: -1 }, { name: "emailNotification_createdAt" }],
    [{ "notifications.whatsapp.status": 1, createdAt: -1 }, { name: "whatsappNotification_createdAt" }],
  ],
  order_events: [
    [{ orderId: 1, createdAt: 1 }, { name: "orderId_createdAt" }],
    [{ orderId: 1, createdAt: -1 }, { name: "orderId_createdAt_desc" }],
  ],
  notification_deliveries: [
    [{ orderId: 1, channel: 1, template: 1 }, { unique: true, name: "uniq_order_channel_template" }],
    [{ status: 1, nextAttemptAt: 1 }, { name: "status_nextAttempt" }],
    [{ lockedUntil: 1 }, { name: "lockedUntil", sparse: true }],
  ],
  audit_logs: [
    [{ actorId: 1, createdAt: -1 }, { name: "actor_createdAt" }],
    [{ entityType: 1, entityId: 1, createdAt: -1 }, { name: "entity_createdAt" }],
  ],
  store_settings: [
    [{ key: 1 }, { unique: true, name: "uniq_key" }],
  ],
};

const client = new MongoClient(uri, { maxPoolSize: 5 });

try {
  await client.connect();
  await client.db(dbName).command({ ping: 1 });
  console.log(`Connected. Database: ${dbName}\n`);

  const db = client.db(dbName);
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));

  let created = 0;
  let indexed = 0;

  for (const [name, indexes] of Object.entries(SCHEMA)) {
    if (existing.has(name)) {
      console.log(`  = ${name} (exists)`);
    } else {
      // A concurrent run can win the race; code 48 means someone else created it first.
      await db.createCollection(name).catch((e) => {
        if (e.code !== 48) throw e;
      });
      created++;
      console.log(`  + ${name}`);
    }
    for (const [keys, opts] of indexes) {
      try {
        await db.collection(name).createIndex(keys, opts);
      } catch (e) {
        // 85 = IndexOptionsConflict, 86 = IndexKeySpecsConflict. Recreate by canonical name so
        // this script remains the source of truth even after an older setup used other options.
        if (
          ![85, 86].includes(e.code) &&
          !["IndexOptionsConflict", "IndexKeySpecsConflict"].includes(e.codeName)
        ) throw e;
        await db.collection(name).dropIndex(opts.name);
        await db.collection(name).createIndex(keys, opts);
        console.log(`    ~ ${name}.${opts.name} recreated (options changed)`);
      }
      indexed++;
    }
  }

  console.log(`\nCollections: ${Object.keys(SCHEMA).length} total, ${created} created.`);
  console.log(`Indexes ensured: ${indexed}.`);
  console.log(`\nNext: npm run db:seed`);
} catch (error) {
  // Never echo the URI - it carries the password.
  console.error(`\nSetup failed: ${error.message}`);
  if (/authentication failed/i.test(error.message)) {
    console.error("Check the database username and password in the connection string.");
  } else if (/ETIMEDOUT|ENOTFOUND|querySrv|timed out/i.test(error.message)) {
    console.error("Check Atlas Network Access allows your IP (0.0.0.0/0 for Workers) and the cluster hostname.");
  }
  process.exitCode = 1;
} finally {
  await client.close();
}
