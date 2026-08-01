import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("public SEO routes and bilingual metadata stay connected to the live catalog", async () => {
  const [sitemap, robots, home, product, worker] = await Promise.all([
    read("app/sitemap.xml/route.ts"),
    read("app/robots.txt/route.ts"),
    read("app/[locale]/page.tsx"),
    read("app/[locale]/products/[brand]/page.tsx"),
    read("worker/index.ts"),
  ]);

  assert.match(sitemap, /getPublicProducts/);
  assert.match(sitemap, /hreflang=\"ar-SA\"/);
  assert.match(sitemap, /hreflang=\"en-SA\"/);
  assert.match(sitemap, /hreflang=\"x-default\"/);
  assert.match(robots, /Sitemap: \$\{SITE_ORIGIN\}\/sitemap\.xml/);
  assert.match(home, /localizedAlternates/);
  assert.match(home, /organizationJsonLd/);
  assert.match(product, /productJsonLd/);
  assert.match(worker, /url\.hostname\.toLowerCase\(\) === \"www\.telalwater\.com\"/);
  assert.match(worker, /Response\.redirect\(url, 308\)/);
});

test("private and transactional route groups opt out of indexing", async () => {
  const routeGroups = [
    "account",
    "admin",
    "sales",
    "login",
    "checkout",
    "cart",
    "signup",
    "forgot-password",
    "reset-password",
    "order",
  ];
  const layouts = await Promise.all(routeGroups.map((group) => read(`app/[locale]/${group}/layout.tsx`)));
  layouts.forEach((source, index) => {
    assert.match(source, /PRIVATE_ROBOTS/, `${routeGroups[index]} must remain noindex`);
  });
});

test("sales order status filter exposes only the implemented workflow states", async () => {
  const sales = await read("app/[locale]/sales/page.tsx");
  const statusBlock = sales.match(/const STATUS_LABEL[\s\S]*?^};/m)?.[0] ?? "";
  assert.match(statusBlock, /new:/);
  assert.match(statusBlock, /contacted:/);
  assert.match(statusBlock, /done:/);
  assert.doesNotMatch(statusBlock, /confirmed|preparing|out_for_delivery|delivered|cancelled/);
});
