import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  addressInputSchema,
  googleMapsUrl,
  profileInputSchema,
} from "../app/lib/customer-account.ts";
import {
  isNotificationJob,
  retryDelaySeconds,
} from "../app/lib/notification-job.ts";

test("customer profile and address validation enforce Saudi phone and captured coordinates", () => {
  assert.equal(
    profileInputSchema.safeParse({ name: "Yousef Ashraf", phone: "+966501234567" }).success,
    true,
  );
  assert.equal(
    profileInputSchema.safeParse({ name: "Y", phone: "123" }).success,
    false,
  );
  assert.equal(
    addressInputSchema.safeParse({
      label: "Home",
      city: "Riyadh",
      district: "Al Olaya",
      fullAddress: "Building 10, King Fahd Road",
      coordinates: { latitude: 24.7136, longitude: 46.6753 },
      isDefault: true,
    }).success,
    true,
  );
  assert.match(
    googleMapsUrl({ latitude: 24.7136, longitude: 46.6753 }),
    /google\.com\/maps\?q=24\.7136,46\.6753/,
  );
});

test("notification jobs are validated and receive bounded retry delays", () => {
  assert.equal(
    isNotificationJob({
      kind: "order",
      orderNumber: "TL-20260730-ABC123",
      template: "order-confirmation",
    }),
    true,
  );
  assert.equal(isNotificationJob({ kind: "order", template: "delete-database" }), false);
  assert.deepEqual(
    [1, 2, 3, 9].map(retryDelaySeconds),
    [60, 300, 1800, 7200],
  );
});

test("checkout and account UI use captured coordinates and staff can operate orders", async () => {
  const [checkout, location, orderRoute, staffRoute, orderOperations, salesPage, adminPage] = await Promise.all([
    readFile(new URL("../app/components/checkout-page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/location-capture.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/orders/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/staff/orders/[orderNumber]/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/order-operations.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/[locale]/sales/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/[locale]/admin/page.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(checkout, /LocationCapture/);
  assert.doesNotMatch(checkout, /name="locationUrl"/);
  assert.match(location, /navigator\.geolocation/);
  assert.match(orderRoute, /googleMapsUrl\(parsed\.delivery\.coordinates\)/);
  assert.match(staffRoute, /order_events/);
  assert.match(staffRoute, /"SALES", "ADMIN"/);
  assert.match(orderOperations, /export function OrderStatusControl/);
  assert.match(salesPage, /<OrderStatusControl/);
  assert.match(adminPage, /<OrderStatusControl/);
  assert.match(checkout, /state === "redirecting"/);
});
