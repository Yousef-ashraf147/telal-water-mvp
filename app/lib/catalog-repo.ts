import type { Db } from "mongodb";
import { isDatabaseConfigured, withDb } from "@/app/lib/mongo";
import {
  CUSTOMER_CATEGORIES,
  PRODUCTS as SEED_PRODUCTS,
  type CustomerCategory,
  type Product,
  type ProductVariant,
} from "@/app/lib/catalog";

/**
 * The live product catalogue, read from MongoDB.
 *
 * `app/lib/catalog.ts` is now seed and fallback data only. It stays as the fallback because a
 * database blip must not empty the shop — but a product created in the admin has to appear here,
 * and an archived one has to disappear, which a hardcoded array can never do.
 *
 * Prices are stored as integer halalas and converted to SAR at this boundary, so nothing
 * downstream has to know about the unit.
 */

type CategoryRow = { _id: unknown; code: string };
const REQUIRED_CATEGORIES = CUSTOMER_CATEGORIES.map((category) => category.id);

function toVariant(raw: Record<string, unknown>, codeById: Map<string, string>): ProductVariant | null {
  const sku = String(raw.sku ?? "");
  if (!sku) return null;

  const prices: Partial<Record<CustomerCategory, number>> = {};
  for (const row of (raw.prices as { customerCategoryId: unknown; amountHalalas: number }[]) ?? []) {
    const code = codeById.get(String(row.customerCategoryId));
    if (code) prices[code as CustomerCategory] = Number(row.amountHalalas) / 100;
  }

  // A published variant must be purchasable in every customer category. Silently casting a
  // partial object lets `undefined` become NaN in cart/order totals.
  if (REQUIRED_CATEGORIES.some((code) => !Number.isFinite(prices[code]))) return null;

  return {
    sku,
    sizeMl: Number(raw.sizeMl) as ProductVariant["sizeMl"],
    bottlesPerCase: Number(raw.bottlesPerCase) as ProductVariant["bottlesPerCase"],
    image: String(raw.bottleImageUrl ?? ""),
    caseImage: raw.caseImageUrl ? String(raw.caseImageUrl) : undefined,
    illustrativeImage: raw.illustrativeImage === true,
    prices: prices as Record<CustomerCategory, number>,
  };
}

/**
 * Published, non-archived products for the storefront.
 * Seed data is used only when MongoDB is not configured (build/local preview). Once production
 * has a database, an empty or failed query remains empty so archived products cannot reappear.
 */
export async function getPublicProducts(): Promise<Product[]> {
  if (!isDatabaseConfigured()) return SEED_PRODUCTS;

  try {
    const mapped = await withDb(async (db) => {
      const [docs, categories, brands] = await Promise.all([
        db
          .collection("products")
          .find({ active: true, archivedAt: null })
          .sort({ sortOrder: 1 })
          .toArray(),
        db.collection("customer_categories").find({}).toArray() as Promise<CategoryRow[]>,
        db.collection("brands").find({}, { projection: { slug: 1, accent: 1, softAccent: 1 } }).toArray(),
      ]);

      const codeById = new Map(categories.map((c) => [String(c._id), String(c.code)]));
      const brandById = new Map(brands.map((b) => [String(b._id), b]));

      return docs.map((d) => {
        const brand = brandById.get(String(d.brandId));
        return {
          slug: String(d.slug) as Product["slug"],
          name: d.name as Product["name"],
          tagline: d.tagline as Product["tagline"],
          description: d.description as Product["description"],
          // Accent lives on the brand; keep the seed colour as a fallback so a product created
          // before brand colours were set still renders in the right palette.
          accent: String(brand?.accent ?? SEED_PRODUCTS.find((p) => p.slug === d.slug)?.accent ?? "#0479a8"),
          softAccent: String(brand?.softAccent ?? SEED_PRODUCTS.find((p) => p.slug === d.slug)?.softAccent ?? "#dff5fb"),
          variants: ((d.variants as Record<string, unknown>[]) ?? [])
            .map((v) => toVariant(v, codeById))
            .filter((v): v is ProductVariant => v !== null),
        } satisfies Product;
      });
    });

    return mapped.filter((p) => p.variants.length > 0);
  } catch (error) {
    console.error("[catalog] database read failed", error);
    return String(process.env.CATALOG_SEED_FALLBACK) === "true" ? SEED_PRODUCTS : [];
  }
}

export async function getPublicProductBySlug(slug: string): Promise<Product | null> {
  return (await getPublicProducts()).find((product) => product.slug === slug) ?? null;
}

/** Compatibility lookup for server callers that only need one SKU. Checkout uses the batch API. */
export async function findVariantInDb(
  sku: string,
): Promise<{ product: Product; variant: ProductVariant } | null> {
  return withDb(async (db) => {
    for (const category of REQUIRED_CATEGORIES) {
      const entry = (await getOrderCatalogEntries(db, [sku], category)).get(sku);
      if (entry) return { product: entry.product, variant: entry.variant };
    }
    return null;
  });
}

export type OrderCatalogEntry = {
  productId: unknown;
  brandId: unknown;
  brandSlug: string;
  product: Product;
  variant: ProductVariant;
  category: {
    code: CustomerCategory;
    name: Product["name"];
  };
  unitPrice: number;
  unitPriceHalalas: number;
};

/**
 * Resolve every checkout SKU and its category price with one MongoDB handle and two batched
 * queries. The caller owns the handle, allowing idempotency checks and insertion to share the
 * same request-scoped connection.
 */
export async function getOrderCatalogEntries(
  db: Db,
  skus: string[],
  categoryCode: CustomerCategory,
): Promise<Map<string, OrderCatalogEntry>> {
  const [category, allCategories, docs] = await Promise.all([
    db.collection("customer_categories").findOne({
      code: categoryCode,
      active: { $ne: false },
    }),
    db.collection("customer_categories").find({ active: { $ne: false } }).toArray(),
    db
      .collection("products")
      .find({
        "variants.sku": { $in: skus },
        active: true,
        archivedAt: null,
      })
      .toArray(),
  ]);
  if (!category) return new Map();

  const brandIds = docs.map((doc) => doc.brandId).filter(Boolean);
  const brands = brandIds.length
    ? await db.collection("brands").find({ _id: { $in: brandIds } }).toArray()
    : [];
  const brandById = new Map(brands.map((brand) => [String(brand._id), brand]));
  const entries = new Map<string, OrderCatalogEntry>();

  for (const doc of docs) {
    const brand = brandById.get(String(doc.brandId));
    for (const raw of (doc.variants as Record<string, unknown>[]) ?? []) {
      const sku = String(raw.sku ?? "");
      if (!skus.includes(sku)) continue;
      const price = ((raw.prices as Array<Record<string, unknown>>) ?? []).find(
        (row) => String(row.customerCategoryId) === String(category._id),
      );
      const unitPriceHalalas = Number(price?.amountHalalas);
      if (!Number.isSafeInteger(unitPriceHalalas) || unitPriceHalalas < 0) continue;

      const fullVariant = toVariant(
        raw,
        new Map(allCategories.map((row) => [String(row._id), String(row.code)])),
      );
      if (!fullVariant) continue;

      const product: Product = {
        slug: String(doc.slug),
        name: doc.name as Product["name"],
        tagline: doc.tagline as Product["tagline"],
        description: doc.description as Product["description"],
        accent: String(brand?.accent ?? "#0479a8"),
        softAccent: String(brand?.softAccent ?? "#dff5fb"),
        variants: [fullVariant],
      };
      entries.set(sku, {
        productId: doc._id,
        brandId: doc.brandId,
        brandSlug: String(brand?.slug ?? doc.slug),
        product,
        variant: fullVariant,
        category: {
          code: categoryCode,
          name: category.name as Product["name"],
        },
        unitPrice: unitPriceHalalas / 100,
        unitPriceHalalas,
      });
    }
  }

  return entries;
}
