import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

async function render(pathname) {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${pathname}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(`http://localhost${pathname}`, { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the Arabic-first storefront without starter metadata", async () => {
  const response = await render("/ar");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /مياه تلال/);
  assert.match(html, /نقاء/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("server-renders the English product catalog", async () => {
  const response = await render("/en/products");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Telal Water/);
  assert.match(html, /Rode Water/);
  assert.match(html, /Hiteen Water/);
  assert.match(html, /Minimum order is 10 cases/);
});

test("keeps catalog and order rules centralized", async () => {
  const [catalog, orderRoute, previewFiles] = await Promise.all([
    readFile(new URL("../app/lib/catalog.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/orders/route.ts", import.meta.url), "utf8"),
    readdir(new URL("../app/_sites-preview/", import.meta.url)),
  ]);

  assert.deepEqual(previewFiles, []);
  assert.match(catalog, /MINIMUM_CASES = 10/);
  assert.match(catalog, /bottlesPerCase: 48/);
  assert.match(catalog, /bottlesPerCase: 40/);
  assert.match(catalog, /bottlesPerCase: 30/);
  assert.match(orderRoute, /totalCases < MINIMUM_CASES/);
  assert.match(orderRoute, /enqueueNotificationJobs/);
  assert.match(orderRoute, /notification_deliveries/);
  assert.match(orderRoute, /getOrderCatalogEntries/);
  assert.match(orderRoute, /verifyTurnstile/);
});
