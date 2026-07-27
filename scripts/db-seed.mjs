/**
 * Seeds brands, customer categories, products and store settings from app/lib/catalog.ts,
 * so the file stays the single source of truth during the migration to database-driven data.
 *
 *   npm run db:seed
 *
 * Idempotent: every write is an upsert keyed on a stable slug/code, so re-running updates
 * rather than duplicating. Run db:setup first - the unique indexes protect these keys.
 *
 * Money is stored as integer halalas (SAR 11 -> 1100) to avoid float rounding on totals.
 */
import { MongoClient } from "mongodb";
import { PRODUCTS, CUSTOMER_CATEGORIES, MINIMUM_CASES, DELIVERY_FEE } from "../app/lib/catalog.ts";
import { TELAL_CONTACT } from "../app/lib/contact.ts";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "telal_water";

if (!uri) {
  console.error("MONGODB_URI is not set. Add it to .env.local, then re-run.");
  process.exit(1);
}

const toHalalas = (sar) => Math.round(sar * 100);
const client = new MongoClient(uri, { maxPoolSize: 5 });

try {
  await client.connect();
  const db = client.db(dbName);
  const now = new Date();
  console.log(`Connected. Database: ${dbName}\n`);

  // 1. Customer categories - the pricing tiers. `code` is stable even if display names change.
  const categoryIds = {};
  for (const [i, c] of CUSTOMER_CATEGORIES.entries()) {
    const res = await db.collection("customer_categories").findOneAndUpdate(
      { code: c.id },
      {
        $set: { name: c.name, description: c.description, active: true, sortOrder: i, updatedAt: now },
        $setOnInsert: { code: c.id, createdAt: now },
      },
      { upsert: true, returnDocument: "after" },
    );
    categoryIds[c.id] = res._id;
  }
  console.log(`  customer_categories  ${CUSTOMER_CATEGORIES.length} upserted`);

  // 2. Brands - one per product line in the catalog.
  const brandIds = {};
  for (const [i, p] of PRODUCTS.entries()) {
    const res = await db.collection("brands").findOneAndUpdate(
      { slug: p.slug },
      {
        $set: {
          name: p.name, description: p.description, accent: p.accent, softAccent: p.softAccent,
          logoUrl: null, active: true, sortOrder: i, updatedAt: now, archivedAt: null,
        },
        $setOnInsert: { slug: p.slug, createdAt: now },
      },
      { upsert: true, returnDocument: "after" },
    );
    brandIds[p.slug] = res._id;
  }
  console.log(`  brands               ${PRODUCTS.length} upserted`);

  // 3. Products with their variants and per-category price snapshots.
  let variantCount = 0;
  for (const [i, p] of PRODUCTS.entries()) {
    const variants = p.variants.map((v) => {
      variantCount++;
      return {
        variantId: v.sku.toLowerCase(),
        sku: v.sku,
        sizeMl: v.sizeMl,
        bottlesPerCase: v.bottlesPerCase,
        bottleImageUrl: v.image,
        caseImageUrl: v.caseImage ?? null,
        illustrativeImage: v.illustrativeImage === true,
        prices: Object.entries(v.prices).map(([code, sar]) => ({
          customerCategoryId: categoryIds[code],
          amountHalalas: toHalalas(sar),
          currency: "SAR",
          taxIncluded: true,
        })),
      };
    });

    await db.collection("products").updateOne(
      { slug: p.slug },
      {
        $set: {
          brandId: brandIds[p.slug], name: p.name, tagline: p.tagline, description: p.description,
          lowSodium: true, active: true, sortOrder: i, variants, updatedAt: now, archivedAt: null,
        },
        // `version` guards against concurrent admin edits later; only initialise it.
        $setOnInsert: { slug: p.slug, version: 1, createdAt: now },
      },
      { upsert: true },
    );
  }
  console.log(`  products             ${PRODUCTS.length} upserted (${variantCount} variants)`);

  // 4. Store settings - one editable commerce config document. Secrets never live here.
  await db.collection("store_settings").updateOne(
    { key: "default" },
    {
      $set: {
        minimumCases: MINIMUM_CASES,
        deliveryFeeHalalas: toHalalas(DELIVERY_FEE),
        vatIncluded: true,
        paymentMethods: ["cash", "debit"],
        contactPhone: TELAL_CONTACT.international,
        whatsappNumber: TELAL_CONTACT.whatsapp,
        updatedAt: now,
      },
      $setOnInsert: { key: "default", createdAt: now },
    },
    { upsert: true },
  );
  console.log(`  store_settings       1 upserted`);

  const counts = {};
  for (const c of ["brands", "customer_categories", "products", "store_settings", "orders", "users"]) {
    counts[c] = await db.collection(c).countDocuments();
  }
  console.log(`\nDocument counts:`, counts);
  console.log(`\nSeed complete.`);
} catch (error) {
  console.error(`\nSeed failed: ${error.message}`);
  if (error.code === 11000) console.error("Duplicate key - run `npm run db:setup` first so unique indexes exist.");
  process.exitCode = 1;
} finally {
  await client.close();
}
