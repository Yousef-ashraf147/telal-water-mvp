import { z } from "zod";
import {
  DELIVERY_FEE,
  findVariantInProducts,
  MAX_CASES_PER_ITEM,
  MINIMUM_CASES,
  PRODUCTS,
} from "@/app/lib/catalog";
import { getCurrentSession } from "@/app/lib/authz";
import { getOrderCatalogEntries } from "@/app/lib/catalog-repo";
import { isDatabaseConfigured, withDb } from "@/app/lib/mongo";
import { verifyTurnstile } from "@/app/lib/turnstile";
import { isValidSaudiMobile, normalizeSaudiPhone } from "@/app/lib/order-validation";
import { coordinatesSchema, googleMapsUrl } from "@/app/lib/customer-account";

const orderSchema = z.object({
  locale: z.enum(["ar", "en"]),
  customerCategory: z.enum(["home", "mosque", "restaurant", "hotel"]),
  paymentMethod: z.enum(["cash", "debit"]),
  idempotencyKey: z.string().uuid(),
  turnstileToken: z.string().min(10).max(2048),
  customer: z.object({
    fullName: z.string().trim().min(3).max(120),
    email: z.string().trim().email().max(200),
    phone: z.string().trim().refine(isValidSaudiMobile, "Enter a valid Saudi mobile number."),
  }),
  delivery: z.object({
    city: z.string().trim().min(2).max(100),
    district: z.string().trim().min(2).max(100),
    address: z.string().trim().min(5).max(500),
    coordinates: coordinatesSchema,
    notes: z.string().trim().max(500).optional().or(z.literal("")),
  }),
  items: z.array(z.object({ sku: z.string().trim().min(3), quantity: z.number().int().min(1).max(MAX_CASES_PER_ITEM) })).min(1).max(50),
});

type ParsedOrder = z.infer<typeof orderSchema>;

function consolidateItems(items: ParsedOrder["items"]): Map<string, number> {
  const quantities = new Map<string, number>();
  for (const item of items) {
    quantities.set(item.sku, (quantities.get(item.sku) ?? 0) + item.quantity);
  }
  return quantities;
}

export async function POST(request: Request) {
  let parsed: ParsedOrder;
  try {
    parsed = orderSchema.parse(await request.json());
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof z.ZodError
            ? "بيانات الطلب غير مكتملة أو غير صحيحة."
            : "تعذر قراءة الطلب.",
      },
      { status: 400 },
    );
  }

  // Cloudflare's siteverify remains mandatory in production. Local development has no real
  // hostname-bound widget or Worker secret, so it uses the same explicit bypass as auth.
  if (import.meta.env.PROD) {
    const verification = await verifyTurnstile(request, parsed.turnstileToken);
    if (!verification.ok) {
      const localizedError = parsed.locale === "ar"
        ? verification.status === 503
          ? "خدمة التحقق الأمني غير متاحة الآن. حاول مرة أخرى بعد قليل."
          : "فشل التحقق الأمني أو انتهت صلاحيته. أعد التحقق ثم حاول مرة أخرى."
        : verification.error;
      return Response.json({ error: localizedError }, { status: verification.status });
    }
  }

  const quantities = consolidateItems(parsed.items);
  const totalCases = [...quantities.values()].reduce((sum, quantity) => sum + quantity, 0);
  if (totalCases < MINIMUM_CASES) {
    return Response.json(
      { error: `الحد الأدنى للطلب هو ${MINIMUM_CASES} كراتين.` },
      { status: 400 },
    );
  }

  if (!isDatabaseConfigured() && String(process.env.ORDER_DEMO_MODE) === "true") {
    const valid = [...quantities.keys()].every((sku) => findVariantInProducts(PRODUCTS, sku));
    if (!valid) {
      return Response.json({ error: "يحتوي الطلب على منتج غير متاح." }, { status: 400 });
    }
    return Response.json(
      { orderNumber: `DEMO-${makeOrderNumber()}`, demo: true },
      { status: 201 },
    );
  }

  if (!isDatabaseConfigured()) {
    return Response.json(
      { error: "خدمة الطلبات غير مهيأة بعد. يرجى التواصل معنا عبر واتساب." },
      { status: 503 },
    );
  }

  const session = await getCurrentSession();

  try {
    const stored = await withDb(async (database) => {
      const orders = database.collection("orders");
      const existing = await orders.findOne({ idempotencyKey: parsed.idempotencyKey });
      if (existing) {
        return { kind: "duplicate" as const, orderNumber: String(existing.orderNumber) };
      }

      // All requested variants, brands, categories and prices are read in batched queries using
      // this one request-scoped MongoDB connection.
      const skuList = [...quantities.keys()];
      const catalog = await getOrderCatalogEntries(
        database,
        skuList,
        parsed.customerCategory,
      );
      if (catalog.size !== skuList.length) return { kind: "unavailable" as const };

      const items = [...quantities.entries()].map(([sku, quantity]) => {
        const entry = catalog.get(sku)!;
        const lineTotalHalalas = entry.unitPriceHalalas * quantity;
        return {
          sku,
          productId: entry.productId,
          brandId: entry.brandId,
          brandSlug: entry.brandSlug,
          productSlug: entry.product.slug,
          productName: entry.product.name,
          sizeMl: entry.variant.sizeMl,
          bottlesPerCase: entry.variant.bottlesPerCase,
          quantity,
          unitPriceHalalas: entry.unitPriceHalalas,
          lineTotalHalalas,
          unitPrice: entry.unitPrice,
          lineTotal: lineTotalHalalas / 100,
        };
      });
      const subtotalHalalas = items.reduce(
        (sum, item) => sum + item.lineTotalHalalas,
        0,
      );
      const deliveryFeeHalalas = Math.round(DELIVERY_FEE * 100);
      const totalHalalas = subtotalHalalas + deliveryFeeHalalas;
      const orderNumber = makeOrderNumber();
      const createdAt = new Date();
      const firstEntry = catalog.get(skuList[0])!;

      const order = {
        orderNumber,
        idempotencyKey: parsed.idempotencyKey,
        userId: session?.id ?? null,
        locale: parsed.locale,
        customerCategory: firstEntry.category,
        paymentMethod: parsed.paymentMethod,
        customer: {
          ...parsed.customer,
          phone: normalizeSaudiPhone(parsed.customer.phone),
        },
        delivery: {
          ...parsed.delivery,
          locationUrl: googleMapsUrl(parsed.delivery.coordinates),
          feeHalalas: deliveryFeeHalalas,
          fee: DELIVERY_FEE,
        },
        items,
        totals: {
          totalCases,
          subtotalHalalas,
          deliveryFeeHalalas,
          totalHalalas,
          subtotal: subtotalHalalas / 100,
          deliveryFee: DELIVERY_FEE,
          total: totalHalalas / 100,
          currency: "SAR",
          taxIncluded: true,
        },
        status: "new",
        notifications: {
          email: { status: "pending", attempts: 0 },
          whatsapp: { status: "pending", attempts: 0 },
          customerEmail: { status: "pending", attempts: 0 },
        },
        createdAt,
        updatedAt: createdAt,
      };

      await orders.insertOne(order);
      return { kind: "created" as const, order };
    });

    if (stored.kind === "duplicate") {
      return Response.json({ orderNumber: stored.orderNumber, duplicate: true });
    }
    if (stored.kind === "unavailable") {
      return Response.json(
        { error: "يحتوي الطلب على منتج غير متاح أو سعر غير مكتمل لهذه الفئة." },
        { status: 400 },
      );
    }

    const order = stored.order;
    const jobs = [
      { kind: "order", orderNumber: order.orderNumber, template: "order-internal" },
      { kind: "order", orderNumber: order.orderNumber, template: "whatsapp-internal" },
      { kind: "order", orderNumber: order.orderNumber, template: "order-confirmation" },
    ] as const;

    // The order and its notification outbox rows are durable before anything is enqueued.
    // A provider outage therefore cannot lose or roll back a valid customer order.
    await withDb(async (database) => {
      await database.collection("notification_deliveries").bulkWrite(
        jobs.map((job) => ({
          updateOne: {
            filter: {
              orderId: order.orderNumber,
              channel: job.template === "whatsapp-internal" ? "whatsapp" : "email",
              template: job.template,
            },
            update: {
              $set: {
                status: "pending",
                nextAttemptAt: new Date(),
                updatedAt: new Date(),
              },
              $setOnInsert: {
                orderId: order.orderNumber,
                channel: job.template === "whatsapp-internal" ? "whatsapp" : "email",
                template: job.template,
                attempts: 0,
                createdAt: new Date(),
              },
            },
            upsert: true,
          },
        })),
      );
    });

    const { deliverNotificationJob, enqueueNotificationJobs } =
      await import("@/app/lib/notification-queue");
    const queued = await enqueueNotificationJobs([...jobs]).catch((error) => {
      console.error("[notifications] queue publish failed", error);
      return false;
    });
    // Local development has no Queue binding. Synchronous fallback also ensures a rare queue
    // publishing failure never strands the outbox rows indefinitely.
    if (!queued) {
      await Promise.all(jobs.map((job) => deliverNotificationJob(job)));
    }

    return Response.json({ orderNumber: order.orderNumber }, { status: 201 });
  } catch (error) {
    const existing = await withDb((database) =>
      database.collection("orders").findOne({ idempotencyKey: parsed.idempotencyKey }),
    ).catch(() => null);
    if (existing) {
      return Response.json({ orderNumber: existing.orderNumber, duplicate: true });
    }
    console.error(
      "Order creation failed",
      error instanceof Error ? error.message : "Unknown error",
    );
    return Response.json(
      { error: "تعذر تأكيد الطلب الآن. لم يتم تسجيل أي دفعة." },
      { status: 500 },
    );
  }
}

/*
 * Historical implementation retained in the first migration commit for audit context. It is
 * commented out and cannot execute; the normalized handler above is the only entry point.
 *
async function legacyPost(request: Request) {
  let parsed: z.infer<typeof orderSchema>;
  try {
    parsed = orderSchema.parse(await request.json());
  } catch (error) {
    return Response.json(
      { error: error instanceof z.ZodError ? "بيانات الطلب غير مكتملة أو غير صحيحة." : "تعذر قراءة الطلب." },
      { status: 400 },
    );
  }

  // Consolidate repeated SKUs so the 10-case minimum cannot be bypassed with malformed payloads.
  const quantities = new Map<string, number>();
  for (const item of parsed.items) quantities.set(item.sku, (quantities.get(item.sku) ?? 0) + item.quantity);
  const totalCases = [...quantities.values()].reduce((sum, quantity) => sum + quantity, 0);
  if (totalCases < MINIMUM_CASES) {
    return Response.json({ error: `الحد الأدنى للطلب هو ${MINIMUM_CASES} كراتين.` }, { status: 400 });
  }

  // Priced from the database, not from app/lib/catalog.ts. The hardcoded array cannot know that
  // a product was archived or repriced, so validating against it would let a stale SKU through
  // at a stale price. `findVariantInDb` matches only active, non-archived products and
  // deliberately has no seed fallback.
  const { findVariantInDb } = await import("@/app/lib/catalog-repo");
  const pricedItems = await Promise.all([...quantities.entries()].map(async ([sku, quantity]) => {
    const entry = await findVariantInDb(sku);
    if (!entry) return null;
    const unitPrice = entry.variant.prices[parsed.customerCategory as CustomerCategory];
    return {
      sku,
      brand: entry.product.slug,
      productName: entry.product.name,
      sizeMl: entry.variant.sizeMl,
      bottlesPerCase: entry.variant.bottlesPerCase,
      quantity,
      unitPrice,
      lineTotal: unitPrice * quantity,
    };
  }));

  if (pricedItems.some((item) => item === null)) {
    return Response.json({ error: "يحتوي الطلب على منتج غير متاح." }, { status: 400 });
  }

  const safeItems = pricedItems.filter((item): item is NonNullable<typeof item> => item !== null);
  const subtotal = safeItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const total = subtotal + DELIVERY_FEE;
  const orderNumber = makeOrderNumber();
  const createdAt = new Date();

  // Local preview mode exercises the full cart and checkout without pretending to persist an order.
  if (!process.env.MONGODB_URI && process.env.ORDER_DEMO_MODE === "true") {
    return Response.json({ orderNumber: `DEMO-${orderNumber}`, demo: true }, { status: 201 });
  }

  if (!process.env.MONGODB_URI) {
    return Response.json({ error: "خدمة الطلبات غير مهيأة بعد. يرجى التواصل معنا عبر واتساب." }, { status: 503 });
  }

  // Load the Node MongoDB driver only when a real Atlas connection is requested.
  // Keeping it out of local demo startup avoids pulling Node-only driver shims into the edge preview runtime.
  const { MongoClient, ServerApiVersion } = await import("mongodb");
  const client = new MongoClient(process.env.MONGODB_URI, {
    maxPoolSize: 5,
    serverApi: { version: ServerApiVersion.v1, strict: true, deprecationErrors: true },
  });

  try {
    await client.connect();
    const database = client.db(process.env.MONGODB_DB || "telal_water");
    const orders = database.collection("orders");

    // Indexes and catalog data are provisioned once by `npm run db:setup` / `npm run db:seed`.
    // They used to be created on every checkout, which cost a round trip per order and — worse —
    // re-upserted the raw catalog shape over the normalized product documents, discarding the
    // brand references and integer-halalas pricing the seed writes.
    const existing = await orders.findOne({ idempotencyKey: parsed.idempotencyKey });
    if (existing) return Response.json({ orderNumber: existing.orderNumber, duplicate: true });

    const order = {
      orderNumber,
      idempotencyKey: parsed.idempotencyKey,
      locale: parsed.locale,
      customerCategory: parsed.customerCategory,
      paymentMethod: parsed.paymentMethod,
      customer: { ...parsed.customer, phone: normalizeSaudiPhone(parsed.customer.phone) },
      delivery: { ...parsed.delivery, fee: DELIVERY_FEE },
      items: safeItems,
      totals: { totalCases, subtotal, deliveryFee: DELIVERY_FEE, total, currency: "SAR", taxIncluded: true },
      status: "new",
      notifications: {
        email: { status: "pending", attempts: 0 },
        whatsapp: { status: "pending", attempts: 0 },
      },
      createdAt,
      updatedAt: createdAt,
    };

    await orders.insertOne(order);

    // Notification failures never delete a valid order. Each channel is tracked for later retry.
    // The customer confirmation is sent alongside the internal alert; a failure on either one
    // is recorded rather than thrown, because the order itself is already valid and stored.
    const { sendOrderConfirmationEmail } = await import("@/app/lib/notifications");
    const [email, whatsapp, confirmation] = await Promise.all([
      sendOrderEmail(order),
      sendWhatsAppNotification(order),
      sendOrderConfirmationEmail({
        to: order.customer.email,
        orderNumber: order.orderNumber,
        customerName: order.customer.fullName,
        totalSar: order.totals.total,
        totalCases: order.totals.totalCases,
        itemLines: order.items.map((item) =>
          parsed.locale === "ar"
            ? `${item.productName.ar} — ${item.sizeMl} مل × ${item.quantity} كرتون — ${item.lineTotal} \u20C1`
            : `${item.productName.en} — ${item.sizeMl}ml x ${item.quantity} cases — \u20C1 ${item.lineTotal}`,
        ),
        locale: parsed.locale,
      }),
    ]);
    await orders.updateOne(
      { orderNumber },
      {
        $set: {
          "notifications.email": { ...email, attempts: 1 },
          "notifications.whatsapp": { ...whatsapp, attempts: 1 },
          "notifications.customerEmail": { ...confirmation, attempts: 1 },
          updatedAt: new Date(),
        },
      },
    );

    // Durable per-channel delivery records, so a retry job can find what still needs sending.
    await database
      .collection("notification_deliveries")
      .bulkWrite(
        (
          [
            ["email", "order-internal", email],
            ["whatsapp", "order-internal", whatsapp],
            ["email", "order-confirmation", confirmation],
          ] as const
        ).map(([channel, template, result]) => ({
          updateOne: {
            filter: { orderId: orderNumber, channel, template },
            update: {
              $set: {
                status: result.status,
                providerMessageId: result.providerId ?? null,
                lastError: result.error ?? null,
                updatedAt: new Date(),
              },
              $setOnInsert: { orderId: orderNumber, channel, template, createdAt: new Date() },
              $inc: { attempts: 1 },
            },
            upsert: true,
          },
        })),
      )
      .catch((e) => console.error("[notifications] delivery log failed", e));

    return Response.json({ orderNumber }, { status: 201 });
  } catch (error) {
    // Duplicate idempotency races are resolved by returning the first stored order.
    const database = client.db(process.env.MONGODB_DB || "telal_water");
    const existing = await database.collection("orders").findOne({ idempotencyKey: parsed.idempotencyKey });
    if (existing) return Response.json({ orderNumber: existing.orderNumber, duplicate: true });
    console.error("Order creation failed", error instanceof Error ? error.message : "Unknown error");
    return Response.json({ error: "تعذر تأكيد الطلب الآن. لم يتم خصم أو تسجيل أي دفعة." }, { status: 500 });
  } finally {
    await client.close().catch(() => undefined);
  }
}
*/

function makeOrderNumber() {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `TL-${date}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
}
