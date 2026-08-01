import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("mobile form controls avoid iOS focus zoom without disabling pinch zoom", async () => {
  const [css, layout] = await Promise.all([
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(css, /textarea \{ font-size: 16px !important; \}/);
  assert.match(layout, /initialScale: 1/);
  assert.doesNotMatch(layout, /maximumScale|userScalable/);
});

test("admin products use a dedicated workspace and mobile-safe price controls", async () => {
  const [navigation, editor, productsPage, css] = await Promise.all([
    readFile(new URL("../app/components/dashboard-ui.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/product-editor.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/[locale]/admin/products/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);
  assert.match(navigation, /key: "products", href: "admin\/products"/);
  assert.doesNotMatch(navigation, /admin#products/);
  assert.match(editor, /admin\/products`/);
  assert.match(productsPage, /active="products"/);
  assert.match(css, /\.price-input \{[\s\S]*grid-template-columns: minmax\(0, 1fr\) auto/);
  assert.match(css, /@media \(max-width: 580px\)[\s\S]*\.variant-price-grid \{ grid-template-columns: 1fr; \}/);
});
