import { withDb } from "@/app/lib/mongo";
import { withAuthorization } from "@/app/lib/authz";
import { recordAudit } from "@/app/lib/audit";
import {
  createProductSchema,
  updateProductSchema,
  duplicateSku,
  type VariantInput,
} from "@/app/lib/product-schema";

/**
 * Admin product create and update.
 *
 * Authorization is enforced here, not by the page rendering the form — a SALES or CUSTOMER
 * session hand-crafting these requests still gets a 403.
 */

async function readJson(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/** Maps `{ home: 1100 }` onto the stored `[{ customerCategoryId, amountHalalas }]` shape. */
function pricesFor(
  input: VariantInput,
  byCode: Map<string, unknown>,
): { customerCategoryId: unknown; amountHalalas: number; currency: string; taxIncluded: boolean }[] {
  return Object.entries(input.prices).map(([code, amountHalalas]) => ({
    customerCategoryId: byCode.get(code),
    amountHalalas,
    currency: "SAR",
    taxIncluded: true,
  }));
}

export const POST = withAuthorization(async (user, request) => {
  const body = await readJson(request);
  if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });

  const parsed = createProductSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid payload", details: parsed.error.issues.slice(0, 5) }, { status: 400 });
  }
  const input = parsed.data;

  const dupe = duplicateSku(input.variants);
  if (dupe) return Response.json({ error: `Duplicate SKU in this product: ${dupe}` }, { status: 400 });

  return withDb(async (db) => {
    const products = db.collection("products");

    if (await products.findOne({ slug: input.slug })) {
      return Response.json({ error: `A product with slug "${input.slug}" already exists.` }, { status: 409 });
    }
    // Checked explicitly so the response names the offending SKU rather than surfacing a raw
    // E11000 from the unique multikey index.
    const skuClash = await products.findOne({ "variants.sku": { $in: input.variants.map((v) => v.sku) } });
    if (skuClash) {
      return Response.json({ error: `One of these SKUs already exists on "${skuClash.slug}".` }, { status: 409 });
    }

    const brand = await db.collection("brands").findOne({ slug: input.brandSlug });
    if (!brand) return Response.json({ error: `Unknown brand "${input.brandSlug}".` }, { status: 400 });

    const categories = await db.collection("customer_categories").find({}).toArray();
    const byCode = new Map(categories.map((c) => [String(c.code), c._id]));
    const missing = input.variants
      .flatMap((v) => Object.keys(v.prices))
      .find((code) => !byCode.has(code));
    if (missing) return Response.json({ error: `Unknown category "${missing}".` }, { status: 400 });

    const now = new Date();
    const sortOrder = await products.countDocuments({});

    await products.insertOne({
      slug: input.slug,
      brandId: brand._id,
      name: input.name,
      tagline: input.tagline,
      description: input.description,
      lowSodium: input.lowSodium ?? true,
      active: input.active ?? false, // new products start unpublished
      sortOrder,
      version: 1,
      variants: input.variants.map((v) => ({
        variantId: v.sku.toLowerCase(),
        sku: v.sku,
        sizeMl: v.sizeMl,
        bottlesPerCase: v.bottlesPerCase,
        bottleImageUrl: v.bottleImageUrl,
        caseImageUrl: v.caseImageUrl ?? null,
        illustrativeImage: v.illustrativeImage === true,
        prices: pricesFor(v, byCode),
      })),
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    });

    await recordAudit(db, user, "product.update", { type: "product", id: input.slug }, {
      created: true,
      variants: input.variants.length,
    });

    return Response.json({ ok: true, slug: input.slug, version: 1 }, { status: 201 });
  });
}, "ADMIN");

export const PATCH = withAuthorization(async (user, request) => {
  const body = await readJson(request);
  if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });

  const parsed = updateProductSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid payload", details: parsed.error.issues.slice(0, 5) }, { status: 400 });
  }
  const input = parsed.data;

  if (input.variants) {
    const dupe = duplicateSku(input.variants);
    if (dupe) return Response.json({ error: `Duplicate SKU in this product: ${dupe}` }, { status: 400 });
  }

  return withDb(async (db) => {
    const products = db.collection("products");
    const current = await products.findOne({ slug: input.slug });
    if (!current) return Response.json({ error: "Product not found" }, { status: 404 });

    if ((current.version ?? 1) !== input.version) {
      return Response.json(
        {
          error: "This product was changed by someone else. Reload and try again.",
          currentVersion: current.version ?? 1,
        },
        { status: 409 },
      );
    }

    const set: Record<string, unknown> = { updatedAt: new Date() };
    const changed: Record<string, unknown> = {};

    if (input.name) { set.name = input.name; changed.name = true; }
    if (input.tagline) { set.tagline = input.tagline; changed.tagline = true; }
    if (input.description) { set.description = input.description; changed.description = true; }
    if (typeof input.active === "boolean") { set.active = input.active; changed.active = input.active; }
    if (typeof input.archived === "boolean") {
      // Archive, never delete: historical orders still reference this product.
      set.archivedAt = input.archived ? new Date() : null;
      changed.archived = input.archived;
    }

    if (input.variants) {
      const clash = await products.findOne({
        slug: { $ne: input.slug },
        "variants.sku": { $in: input.variants.map((v) => v.sku) },
      });
      if (clash) {
        return Response.json({ error: `One of these SKUs already exists on "${clash.slug}".` }, { status: 409 });
      }

      const categories = await db.collection("customer_categories").find({}).toArray();
      const byCode = new Map(categories.map((c) => [String(c.code), c._id]));
      const missing = input.variants.flatMap((v) => Object.keys(v.prices)).find((code) => !byCode.has(code));
      if (missing) return Response.json({ error: `Unknown category "${missing}".` }, { status: 400 });

      set.variants = input.variants.map((v) => ({
        variantId: v.sku.toLowerCase(),
        sku: v.sku,
        sizeMl: v.sizeMl,
        bottlesPerCase: v.bottlesPerCase,
        bottleImageUrl: v.bottleImageUrl,
        caseImageUrl: v.caseImageUrl ?? null,
        illustrativeImage: v.illustrativeImage === true,
        prices: pricesFor(v, byCode),
      }));
      changed.variants = input.variants.length;
    }

    const result = await products.findOneAndUpdate(
      { slug: input.slug, version: input.version },
      { $set: set, $inc: { version: 1 } },
      { returnDocument: "after" },
    );
    // Null means the version moved between the read and the write.
    if (!result) return Response.json({ error: "Concurrent update, please retry." }, { status: 409 });

    const action =
      changed.archived !== undefined
        ? changed.archived ? "product.archive" : "product.restore"
        : changed.active !== undefined
          ? "product.publish"
          : "product.update";
    await recordAudit(db, user, action, { type: "product", id: input.slug }, changed);

    return Response.json({ ok: true, slug: input.slug, version: result.version });
  });
}, "ADMIN");
