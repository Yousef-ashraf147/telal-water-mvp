import { z } from "zod";

/** Shared validation for admin product writes, so create and edit cannot drift apart. */

export const CATEGORY_CODES = ["home", "mosque", "restaurant", "hotel"] as const;

const localized = z.object({
  ar: z.string().min(1).max(400),
  en: z.string().min(1).max(400),
});

const priceHalalas = z.number().int().min(0).max(1_000_000);

export const variantSchema = z.object({
  // Uppercase, no spaces: SKUs end up in exports, WhatsApp templates and order snapshots.
  sku: z
    .string()
    .min(3)
    .max(48)
    .regex(/^[A-Z0-9-]+$/, "SKU may contain only A-Z, 0-9 and hyphens"),
  sizeMl: z.number().int().min(50).max(20000),
  bottlesPerCase: z.number().int().min(1).max(500),
  bottleImageUrl: z.string().min(1).max(300),
  caseImageUrl: z.string().max(300).nullable().optional(),
  illustrativeImage: z.boolean().optional(),
  // Integer halalas. Floats here are how rounding drift reaches an invoice.
  // Every category is mandatory. A partial price table would make a published product visible
  // but impossible to total safely for one class of customer.
  prices: z.object({
    home: priceHalalas,
    mosque: priceHalalas,
    restaurant: priceHalalas,
    hotel: priceHalalas,
  }),
});

export const createProductSchema = z.object({
  slug: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Slug may contain only lowercase letters, numbers and hyphens"),
  brandSlug: z.string().min(1).max(60),
  name: localized,
  tagline: localized,
  description: localized,
  lowSodium: z.boolean().optional(),
  active: z.boolean().optional(),
  variants: z.array(variantSchema).min(1).max(12),
});

export const updateProductSchema = z.object({
  slug: z.string().min(1).max(60),
  // Optimistic concurrency: the client echoes the version it loaded.
  version: z.number().int().nonnegative(),
  name: localized.optional(),
  tagline: localized.optional(),
  description: localized.optional(),
  active: z.boolean().optional(),
  archived: z.boolean().optional(),
  variants: z.array(variantSchema).min(1).max(12).optional(),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type VariantInput = z.infer<typeof variantSchema>;

/** Rejects duplicate SKUs inside one product before Mongo's unique index has to. */
export function duplicateSku(variants: { sku: string }[]): string | null {
  const seen = new Set<string>();
  for (const v of variants) {
    if (seen.has(v.sku)) return v.sku;
    seen.add(v.sku);
  }
  return null;
}
