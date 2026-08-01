import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  findVariantInProducts,
  formatSar,
  PRODUCTS,
  SAR_SYMBOL,
} from "../app/lib/catalog.ts";
import { buildOrderQuery } from "../app/lib/order-query.ts";

test("dynamic database products use the same catalog lookup as seed products", () => {
  const dynamic = {
    slug: "admin-created-water",
    name: { ar: "منتج", en: "Product" },
    tagline: { ar: "وصف", en: "Tagline" },
    description: { ar: "تفاصيل", en: "Description" },
    accent: "#0479a8",
    softAccent: "#dff5fb",
    variants: [{
      sku: "ADMIN-330-CASE",
      sizeMl: 330,
      bottlesPerCase: 40,
      image: "/media/uploads/products/example.webp",
      prices: { home: 11, mosque: 10, restaurant: 10, hotel: 10 },
    }],
  };

  assert.equal(findVariantInProducts([...PRODUCTS, dynamic], "ADMIN-330-CASE")?.product.slug, dynamic.slug);
  assert.equal(findVariantInProducts(PRODUCTS, "ADMIN-330-CASE"), null);
});

test("all storefront currency formatting uses the official Saudi Riyal Unicode sign", () => {
  assert.equal(SAR_SYMBOL.codePointAt(0), 0x20c1);
  assert.match(formatSar(11, "ar"), /⃁/u);
  assert.match(formatSar(11, "en"), /⃁/u);
  assert.doesNotMatch(formatSar(11, "ar"), /ر\.س|SAR/u);
  assert.doesNotMatch(formatSar(11, "en"), /ر\.س|SAR/u);
});

test("sales query combines normalized category, date, location, SKU and notification filters", () => {
  const query = buildOrderQuery({
    category: "hotel",
    from: "2026-07-01",
    to: "2026-07-28",
    sku: "TELAL-330",
    city: "Riyadh",
    notification: "failed",
  });

  assert.ok(Array.isArray(query.$and));
  const json = JSON.stringify(query, (_key, value) =>
    value instanceof RegExp ? value.source : value,
  );
  assert.match(json, /customerCategory\.code/);
  assert.match(json, /items\.sku/);
  assert.match(json, /delivery\.city/);
  assert.match(json, /notifications\.whatsapp\.status/);
  const dateClause = query.$and.find((clause) => clause.createdAt);
  assert.equal(dateClause.createdAt.$gte.toISOString(), "2026-07-01T00:00:00.000Z");
  assert.equal(dateClause.createdAt.$lt.toISOString(), "2026-07-29T00:00:00.000Z");
});

test("storefront commerce consumers no longer import the seed-only SKU lookup", async () => {
  const files = await Promise.all([
    "app/components/cart-provider.tsx",
    "app/components/cart-page.tsx",
    "app/components/checkout-page.tsx",
    "app/components/site-shell.tsx",
  ].map((path) => readFile(new URL(`../${path}`, import.meta.url), "utf8")));

  for (const source of files) assert.doesNotMatch(source, /\bfindVariant\(/);
  assert.match(files[0], /findVariantInProducts\(products,/);

  const orderRoute = await readFile(
    new URL("../app/api/orders/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(orderRoute, /getOrderCatalogEntries/);
  assert.match(orderRoute, /userId: session\?\.id \?\? null/);
  assert.match(orderRoute, /unitPriceHalalas/);
});
