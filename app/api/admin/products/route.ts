import { z } from "zod";
import { withDb } from "@/app/lib/mongo";
import { withAuthorization } from "@/app/lib/authz";
import { recordAudit } from "@/app/lib/audit";

/**
 * Admin product mutations. Authorization is enforced here, not by the page that renders the
 * form — a SALES or CUSTOMER session hand-crafting this request still gets a 403.
 */

const patchSchema = z.object({
  slug: z.string().min(1).max(80),
  // Optimistic concurrency: the client echoes the version it loaded. If another admin saved in
  // the meantime the versions differ and this write is refused rather than silently clobbering.
  version: z.number().int().nonnegative(),
  active: z.boolean().optional(),
  archived: z.boolean().optional(),
  prices: z
    .array(
      z.object({
        sku: z.string().min(1),
        categoryCode: z.enum(["home", "mosque", "restaurant", "hotel"]),
        // Integer halalas only. Accepting a float here is how rounding drift gets into totals.
        amountHalalas: z.number().int().min(0).max(1_000_000),
      }),
    )
    .max(64)
    .optional(),
});

export const PATCH = withAuthorization(async (user, request) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid payload", details: parsed.error.issues.slice(0, 5) }, { status: 400 });
  }
  const input = parsed.data;

  return withDb(async (db) => {
    const products = db.collection("products");
    const current = await products.findOne({ slug: input.slug });
    if (!current) return Response.json({ error: "Product not found" }, { status: 404 });

    if ((current.version ?? 1) !== input.version) {
      return Response.json(
        { error: "This product was changed by someone else. Reload and try again.", currentVersion: current.version ?? 1 },
        { status: 409 },
      );
    }

    const set: Record<string, unknown> = { updatedAt: new Date() };
    const changed: Record<string, unknown> = {};

    if (typeof input.active === "boolean") {
      set.active = input.active;
      changed.active = input.active;
    }
    if (typeof input.archived === "boolean") {
      // Archive, never delete: historical orders still reference this product.
      set.archivedAt = input.archived ? new Date() : null;
      changed.archived = input.archived;
    }

    if (input.prices?.length) {
      const categories = await db.collection("customer_categories").find({}).toArray();
      const byCode = new Map(categories.map((c) => [String(c.code), c._id]));
      const variants = Array.isArray(current.variants) ? [...current.variants] : [];

      for (const p of input.prices) {
        const variant = variants.find((v: { sku: string }) => v.sku === p.sku);
        if (!variant) return Response.json({ error: `Unknown SKU ${p.sku}` }, { status: 400 });
        const categoryId = byCode.get(p.categoryCode);
        if (!categoryId) return Response.json({ error: `Unknown category ${p.categoryCode}` }, { status: 400 });

        const row = (variant.prices ?? []).find(
          (r: { customerCategoryId: unknown }) => String(r.customerCategoryId) === String(categoryId),
        );
        if (row) row.amountHalalas = p.amountHalalas;
        else
          variant.prices = [
            ...(variant.prices ?? []),
            { customerCategoryId: categoryId, amountHalalas: p.amountHalalas, currency: "SAR", taxIncluded: true },
          ];
      }
      set.variants = variants;
      changed.prices = input.prices.length;
    }

    const result = await products.findOneAndUpdate(
      { slug: input.slug, version: input.version },
      { $set: set, $inc: { version: 1 } },
      { returnDocument: "after" },
    );

    // A null result means the version moved between the read and the write.
    if (!result) return Response.json({ error: "Concurrent update, please retry." }, { status: 409 });

    const action = changed.archived !== undefined ? (changed.archived ? "product.archive" : "product.restore") : changed.active !== undefined ? "product.publish" : "product.update";
    await recordAudit(db, user, action, { type: "product", id: input.slug }, changed);

    return Response.json({ ok: true, slug: input.slug, version: result.version });
  });
}, "ADMIN");
