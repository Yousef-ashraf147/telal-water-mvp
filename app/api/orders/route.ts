import { Resend } from "resend";
import { z } from "zod";
import {
  CustomerCategory,
  DELIVERY_FEE,
  findVariant,
  MINIMUM_CASES,
} from "@/app/lib/catalog";
import { isValidSaudiMobile, normalizeSaudiPhone } from "@/app/lib/order-validation";

const orderSchema = z.object({
  locale: z.enum(["ar", "en"]),
  customerCategory: z.enum(["home", "mosque", "restaurant", "hotel"]),
  paymentMethod: z.enum(["cash", "debit"]),
  idempotencyKey: z.string().uuid(),
  customer: z.object({
    fullName: z.string().trim().min(3).max(120),
    email: z.string().trim().email().max(200),
    phone: z.string().trim().refine(isValidSaudiMobile, "Enter a valid Saudi mobile number."),
  }),
  delivery: z.object({
    city: z.string().trim().min(2).max(100),
    district: z.string().trim().min(2).max(100),
    address: z.string().trim().min(5).max(500),
    locationUrl: z.string().trim().url().max(1000),
    notes: z.string().trim().max(500).optional().or(z.literal("")),
  }),
  items: z.array(z.object({ sku: z.string().trim().min(3), quantity: z.number().int().min(1).max(999) })).min(1).max(50),
});

type NotificationResult = {
  status: "sent" | "skipped" | "failed";
  providerId?: string;
  error?: string;
};

type NotificationOrder = {
  orderNumber: string;
  customerCategory: CustomerCategory;
  paymentMethod: "cash" | "debit";
  customer: { fullName: string; email: string; phone: string };
  delivery: { city: string; district: string; address: string; locationUrl: string };
  items: Array<{
    productName: { ar: string; en: string };
    sizeMl: number;
    quantity: number;
    lineTotal: number;
  }>;
  totals: { total: number };
};

// Default internal recipient for every successfully stored order.
const DEFAULT_ORDER_NOTIFICATION_EMAIL = "yramzy@sumerge.com";

export async function POST(request: Request) {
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

  const pricedItems = [...quantities.entries()].map(([sku, quantity]) => {
    const entry = findVariant(sku);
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
  });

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
            ? `${item.productName.ar} — ${item.sizeMl} مل × ${item.quantity} كرتون — ${item.lineTotal} ر.س`
            : `${item.productName.en} — ${item.sizeMl}ml x ${item.quantity} cases — SAR ${item.lineTotal}`,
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

function makeOrderNumber() {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `TL-${date}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
}

async function sendOrderEmail(order: NotificationOrder): Promise<NotificationResult> {
  const recipient = process.env.ORDER_NOTIFICATION_EMAIL || DEFAULT_ORDER_NOTIFICATION_EMAIL;
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return { status: "skipped", error: "Email environment is incomplete" };

  try {
    const resend = new Resend(apiKey);
    const itemLines = order.items
      .map((item) => `${item.productName.ar} - ${item.sizeMl} مل - ${item.quantity} كرتون - ${item.lineTotal} ر.س`)
      .join("\n");
    const { data, error } = await resend.emails.send({
      from,
      to: [recipient],
      subject: `طلب جديد ${order.orderNumber} - مياه تلال`,
      text: [
        `طلب جديد: ${order.orderNumber}`,
        `الفئة: ${order.customerCategory}`,
        `العميل: ${order.customer.fullName}`,
        `الجوال: ${order.customer.phone}`,
        `البريد: ${order.customer.email}`,
        `العنوان: ${order.delivery.city} - ${order.delivery.district} - ${order.delivery.address}`,
        `الموقع: ${order.delivery.locationUrl}`,
        "",
        itemLines,
        "",
        `الإجمالي: ${order.totals.total} ر.س شامل الضريبة`,
        `الدفع: ${order.paymentMethod === "cash" ? "نقدًا" : "بطاقة مدى عند الاستلام"}`,
      ].join("\n"),
    }, { idempotencyKey: `telal-${order.orderNumber}` });
    if (error) throw new Error(error.message);
    return { status: "sent", providerId: data?.id };
  } catch (error) {
    return { status: "failed", error: error instanceof Error ? error.message.slice(0, 250) : "Unknown email error" };
  }
}

async function sendWhatsAppNotification(order: NotificationOrder): Promise<NotificationResult> {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const recipient = process.env.WHATSAPP_NOTIFICATION_TO;
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME;
  const graphVersion = process.env.WHATSAPP_GRAPH_VERSION;
  if (!phoneNumberId || !accessToken || !recipient || !templateName || !graphVersion) {
    return { status: "skipped", error: "WhatsApp environment is incomplete" };
  }

  try {
    const itemSummary = order.items.map((item) => `${item.productName.ar} ${item.sizeMl}مل × ${item.quantity}`).join("، ");
    const response = await fetch(`https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipient.replace(/\D/g, ""),
        type: "template",
        template: {
          name: templateName,
          language: { code: "ar" },
          components: [{
            type: "body",
            parameters: [
              order.orderNumber,
              order.customerCategory,
              order.customer.fullName,
              order.customer.phone,
              `${order.delivery.city} - ${order.delivery.district} - ${order.delivery.address}`,
              order.delivery.locationUrl,
              itemSummary,
              `${order.totals.total}`,
            ].map((text) => ({ type: "text", text })),
          }],
        },
      }),
    });
    const body = (await response.json()) as { messages?: Array<{ id: string }>; error?: { message?: string } };
    if (!response.ok) throw new Error(body.error?.message || "WhatsApp rejected the message");
    return { status: "sent", providerId: body.messages?.[0]?.id };
  } catch (error) {
    return { status: "failed", error: error instanceof Error ? error.message.slice(0, 250) : "Unknown WhatsApp error" };
  }
}
