import { withDb } from "@/app/lib/mongo";
import { formatSar } from "@/app/lib/catalog";
import type { SendResult } from "@/app/lib/notifications";
import type { NotificationJob } from "@/app/lib/notification-job";
export type { NotificationJob } from "@/app/lib/notification-job";

type OrderNotificationDocument = {
  orderNumber: string;
  locale: "ar" | "en";
  customerCategory: string | { code: string };
  customer: { fullName: string; email: string; phone: string };
  delivery: { city: string; district: string; address: string; locationUrl: string };
  paymentMethod: "cash" | "debit";
  items: Array<{
    productName: { ar: string; en: string };
    sizeMl: number;
    quantity: number;
    lineTotal: number;
  }>;
  totals: { total: number; totalCases: number };
};

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function normalizeOrderDocument(document: Record<string, unknown>): OrderNotificationDocument | null {
  const customer = objectValue(document.customer);
  const delivery = objectValue(document.delivery);
  const totals = objectValue(document.totals);
  const rawItems = Array.isArray(document.items) ? document.items : [];
  const orderNumber = String(document.orderNumber ?? "");
  if (!orderNumber || !customer.email) return null;
  return {
    orderNumber,
    locale: document.locale === "en" ? "en" : "ar",
    customerCategory:
      typeof document.customerCategory === "string"
        ? document.customerCategory
        : { code: String(objectValue(document.customerCategory).code ?? "") },
    paymentMethod: document.paymentMethod === "debit" ? "debit" : "cash",
    customer: {
      fullName: String(customer.fullName ?? ""),
      email: String(customer.email ?? ""),
      phone: String(customer.phone ?? ""),
    },
    delivery: {
      city: String(delivery.city ?? ""),
      district: String(delivery.district ?? ""),
      address: String(delivery.address ?? ""),
      locationUrl: String(delivery.locationUrl ?? ""),
    },
    items: rawItems.map((rawItem) => {
      const item = objectValue(rawItem);
      const name = objectValue(item.productName);
      return {
        productName: { ar: String(name.ar ?? ""), en: String(name.en ?? "") },
        sizeMl: Number(item.sizeMl ?? 0),
        quantity: Number(item.quantity ?? 0),
        lineTotal: Number(item.lineTotal ?? 0),
      };
    }),
    totals: {
      total: Number(totals.total ?? 0),
      totalCases: Number(totals.totalCases ?? 0),
    },
  };
}

async function notificationQueue(): Promise<Queue<NotificationJob> | null> {
  // Vinext can expose a production-like NODE_ENV while running `vinext dev`. Vite's build flag
  // correctly distinguishes localhost, where no Queue consumer is running and auth emails must
  // fall back to direct delivery through Resend.
  if (!import.meta.env.PROD) return null;
  try {
    const { env } = await import("cloudflare:workers");
    return env.NOTIFICATION_QUEUE as Queue<NotificationJob>;
  } catch {
    return null;
  }
}

export async function enqueueNotificationJobs(jobs: NotificationJob[]): Promise<boolean> {
  const queue = await notificationQueue();
  if (!queue) return false;
  await queue.sendBatch(jobs.map((body) => ({ body })));
  return true;
}

function resultForOrder(
  order: OrderNotificationDocument,
  template: Extract<NotificationJob, { kind: "order" }>["template"],
): Promise<SendResult> {
  if (template === "order-internal") {
    return import("@/app/lib/notifications").then(({ sendOrderNotificationEmail }) =>
      sendOrderNotificationEmail(order),
    );
  }
  if (template === "whatsapp-internal") {
    return import("@/app/lib/whatsapp").then(({ sendWhatsAppNotification }) =>
      sendWhatsAppNotification(order),
    );
  }
  return import("@/app/lib/notifications").then(({ sendOrderConfirmationEmail }) =>
    sendOrderConfirmationEmail({
      to: String(order.customer.email),
      orderNumber: String(order.orderNumber),
      customerName: String(order.customer.fullName),
      totalSar: Number(order.totals.total),
      totalCases: Number(order.totals.totalCases),
      itemLines: order.items.map((item) =>
        order.locale === "en"
          ? `${item.productName.en} — ${item.sizeMl}ml × ${item.quantity} cases — ${formatSar(item.lineTotal, "en")}`
          : `${item.productName.ar} — ${item.sizeMl} مل × ${item.quantity} كرتون — ${formatSar(item.lineTotal, "ar")}`,
      ),
      locale: order.locale === "en" ? "en" : "ar",
    }),
  );
}

function orderNotificationKey(
  template: Extract<NotificationJob, { kind: "order" }>["template"],
): "email" | "whatsapp" | "customerEmail" {
  if (template === "order-internal") return "email";
  if (template === "whatsapp-internal") return "whatsapp";
  return "customerEmail";
}

export async function deliverNotificationJob(job: NotificationJob): Promise<SendResult> {
  if (job.kind === "auth") {
    const notifications = await import("@/app/lib/notifications");
    return job.template === "verify-email"
      ? notifications.sendEmailVerification(job)
      : notifications.sendPasswordResetEmail(job);
  }

  return withDb(async (db) => {
    const deliveryFilter = {
      orderId: job.orderNumber,
      channel: job.template === "whatsapp-internal" ? "whatsapp" : "email",
      template: job.template,
    };
    const now = new Date();
    const delivery = await db.collection("notification_deliveries").findOneAndUpdate(
      {
        ...deliveryFilter,
        status: { $nin: ["sent", "skipped"] },
        $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }, { lockedUntil: { $exists: false } }],
      },
      {
        $set: {
          status: "processing",
          lockedUntil: new Date(now.getTime() + 60_000),
          lastAttemptAt: now,
          updatedAt: now,
        },
        $inc: { attempts: 1 },
      },
      { returnDocument: "after" },
    );

    if (!delivery) {
      const existing = await db.collection("notification_deliveries").findOne(deliveryFilter);
      return existing?.status === "sent"
        ? { status: "sent", providerId: existing.providerMessageId }
        : { status: "skipped", error: "Notification is already being processed" };
    }

    const order = await db.collection("orders").findOne({ orderNumber: job.orderNumber });
    if (!order) {
      const missing = { status: "failed", error: "Order no longer exists" } as const;
      await db.collection("notification_deliveries").updateOne(
        deliveryFilter,
        { $set: { ...missing, lockedUntil: null, updatedAt: new Date() } },
      );
      return missing;
    }

    const normalizedOrder = normalizeOrderDocument(order);
    if (!normalizedOrder) {
      const invalid = { status: "failed", error: "Order notification data is incomplete" } as const;
      await db.collection("notification_deliveries").updateOne(
        deliveryFilter,
        { $set: { ...invalid, lockedUntil: null, updatedAt: new Date() } },
      );
      return invalid;
    }
    const result = await resultForOrder(normalizedOrder, job.template);
    const notificationKey = orderNotificationKey(job.template);
    const completedAt = new Date();
    await Promise.all([
      db.collection("notification_deliveries").updateOne(
        deliveryFilter,
        {
          $set: {
            status: result.status,
            provider: result.provider ?? null,
            providerMessageId: result.providerId ?? null,
            lastError: result.error ?? null,
            nextAttemptAt: result.status === "failed"
              ? new Date(completedAt.getTime() + 60_000)
              : null,
            lockedUntil: null,
            updatedAt: completedAt,
          },
        },
      ),
      db.collection("orders").updateOne(
        { orderNumber: job.orderNumber },
        {
          $set: {
            [`notifications.${notificationKey}`]: {
              ...result,
              attempts: Number(delivery.attempts ?? 1),
            },
            updatedAt: completedAt,
          },
        },
      ),
    ]);
    return result;
  });
}

/** Re-publishes outbox rows that were stored but never reached the Queue producer. */
export async function recoverPendingOrderNotifications(
  queue: Queue<NotificationJob>,
): Promise<number> {
  return withDb(async (db) => {
    const now = new Date();
    const rows = await db
      .collection("notification_deliveries")
      .find({
        status: { $in: ["pending", "failed"] },
        attempts: { $lt: 5 },
        $or: [
          { nextAttemptAt: { $lte: now } },
          { nextAttemptAt: null },
          { nextAttemptAt: { $exists: false } },
        ],
      })
      .sort({ nextAttemptAt: 1, createdAt: 1 })
      .limit(50)
      .toArray();
    const jobs = rows.flatMap((row): NotificationJob[] => {
      const template = String(row.template);
      if (!["order-internal", "order-confirmation", "whatsapp-internal"].includes(template)) {
        return [];
      }
      return [{
        kind: "order",
        orderNumber: String(row.orderId),
        template: template as Extract<NotificationJob, { kind: "order" }>["template"],
      }];
    });
    if (!jobs.length) return 0;
    await queue.sendBatch(jobs.map((body) => ({ body })));
    await db.collection("notification_deliveries").updateMany(
      { _id: { $in: rows.map((row) => row._id) } },
      {
        $set: {
          nextAttemptAt: new Date(now.getTime() + 5 * 60_000),
          updatedAt: now,
        },
      },
    );
    return jobs.length;
  });
}
