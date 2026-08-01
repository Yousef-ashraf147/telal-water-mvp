import { formatSar } from "@/app/lib/catalog";

/**
 * Transactional email for password resets, customer confirmations, and the internal order alert.
 *
 * Production prefers Cloudflare Email Service when an EMAIL binding is available. Resend remains
 * a supported fallback, which is useful while telalwater.com is still managed outside Cloudflare.
 * Provider failures are returned to the caller so they can be stored in notification_deliveries;
 * a valid order is never rolled back just because a notification provider is unavailable.
 */

export type SendResult = {
  status: "sent" | "skipped" | "failed";
  provider?: "cloudflare" | "resend" | "whatsapp";
  providerId?: string;
  error?: string;
};

type EmailAddress = { email: string; name?: string };
type CloudflareEmailBinding = {
  send(message: {
    to: string | EmailAddress | Array<string | EmailAddress>;
    from: string | EmailAddress;
    replyTo?: string | EmailAddress;
    subject: string;
    html: string;
    text: string;
  }): Promise<{ messageId?: string }>;
};

const DEFAULT_FROM = "Telal Water <noreply@telalwater.com>";
const DEFAULT_REPLY_TO = "a.zaky@telalwater.com";
const DEFAULT_ORDER_RECIPIENT = "a.zaky@telalwater.com";

function emailConfig() {
  return {
    resendApiKey: process.env.RESEND_API_KEY,
    from: process.env.EMAIL_FROM?.trim() || DEFAULT_FROM,
    replyTo: process.env.EMAIL_REPLY_TO?.trim() || DEFAULT_REPLY_TO,
  };
}

function parseAddress(value: string): EmailAddress {
  const match = value.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  if (!match) return { email: value.trim() };
  return { email: match[2].trim(), name: match[1].trim() || undefined };
}

function escapeHtml(value: string | number): string {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function getCloudflareEmailBinding(): Promise<CloudflareEmailBinding | null> {
  // Local development intentionally uses Resend or a logged skip. A simulated binding would say
  // "sent" even though Wrangler only wrote the message to disk, which is misleading in testing.
  if (process.env.NODE_ENV !== "production") return null;
  try {
    const { env } = await import("cloudflare:workers");
    return (
      env as unknown as { EMAIL?: CloudflareEmailBinding }
    ).EMAIL ?? null;
  } catch {
    return null;
  }
}

async function sendEmail(args: {
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey?: string;
}): Promise<SendResult> {
  const { resendApiKey, from, replyTo } = emailConfig();
  const cloudflareEmail = await getCloudflareEmailBinding();

  if (cloudflareEmail) {
    try {
      const response = await cloudflareEmail.send({
        from: parseAddress(from),
        to: args.to,
        replyTo,
        subject: args.subject,
        html: args.html,
        text: args.text,
      });
      return {
        status: "sent",
        provider: "cloudflare",
        providerId: response.messageId,
      };
    } catch (error) {
      // A configured Resend key is a deliberate fallback while the Cloudflare sending domain is
      // onboarding. Otherwise preserve the actual Cloudflare failure for the Sales dashboard.
      if (!resendApiKey) {
        return {
          status: "failed",
          provider: "cloudflare",
          error: error instanceof Error ? error.message.slice(0, 250) : "Cloudflare email failed",
        };
      }
    }
  }

  if (!resendApiKey) {
    console.warn(`[email] skipped "${args.subject}" — no EMAIL binding or RESEND_API_KEY`);
    return {
      status: "skipped",
      error: "Email provider is not configured",
    };
  }

  try {
    const { Resend } = await import("resend");
    const resend = new Resend(resendApiKey);
    const { data, error } = await resend.emails.send(
      {
        from,
        to: [args.to],
        replyTo,
        subject: args.subject,
        html: args.html,
        text: args.text,
      },
      args.idempotencyKey ? { idempotencyKey: args.idempotencyKey } : undefined,
    );
    if (error) {
      return {
        status: "failed",
        provider: "resend",
        error: error.message.slice(0, 250),
      };
    }
    return { status: "sent", provider: "resend", providerId: data?.id };
  } catch (error) {
    return {
      status: "failed",
      provider: "resend",
      error: error instanceof Error ? error.message.slice(0, 250) : "Unknown email error",
    };
  }
}

export function getEmailConfigurationStatus() {
  return {
    resendConfigured: Boolean(process.env.RESEND_API_KEY),
    from: emailConfig().from,
    replyTo: emailConfig().replyTo,
    orderRecipient:
      process.env.ORDER_NOTIFICATION_EMAIL?.trim() || DEFAULT_ORDER_RECIPIENT,
  };
}

export async function sendPasswordResetEmail(args: {
  to: string;
  name?: string;
  url: string;
  locale: "ar" | "en";
}): Promise<SendResult> {
  const isArabic = args.locale === "ar";
  const greeting = isArabic
    ? `مرحبًا ${args.name ?? ""}`.trim()
    : `Hello ${args.name ?? ""}`.trim();
  const text = isArabic
    ? [
        greeting,
        "",
        "وصلنا طلب لإعادة تعيين كلمة المرور الخاصة بحسابك في مياه تلال.",
        "افتح الرابط التالي لاختيار كلمة مرور جديدة. الرابط صالح لمدة ساعة واحدة:",
        args.url,
        "",
        "إذا لم تطلب ذلك، تجاهل هذه الرسالة ولن يتغيّر أي شيء.",
      ].join("\n")
    : [
        greeting,
        "",
        "We received a request to reset the password for your Telal Water account.",
        "Open the link below to choose a new password. It is valid for one hour:",
        args.url,
        "",
        "If you did not request this, ignore this email and nothing will change.",
      ].join("\n");

  return sendEmail({
    to: args.to,
    subject: isArabic
      ? "إعادة تعيين كلمة المرور - مياه تلال"
      : "Reset your password - Telal Water",
    text,
    html: `
      <main dir="${isArabic ? "rtl" : "ltr"}" style="font-family:Arial,sans-serif;line-height:1.7;color:#08384d">
        <h2>${escapeHtml(greeting)}</h2>
        <p>${isArabic ? "وصلنا طلب لإعادة تعيين كلمة المرور الخاصة بحسابك في مياه تلال." : "We received a request to reset the password for your Telal Water account."}</p>
        <p><a href="${escapeHtml(args.url)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#087fa7;color:#fff;text-decoration:none">${isArabic ? "اختيار كلمة مرور جديدة" : "Choose a new password"}</a></p>
        <p>${isArabic ? "إذا لم تطلب ذلك، تجاهل هذه الرسالة." : "If you did not request this, ignore this email."}</p>
      </main>`,
  });
}

export async function sendEmailVerification(args: {
  to: string;
  name?: string;
  url: string;
  locale: "ar" | "en";
}): Promise<SendResult> {
  const isArabic = args.locale === "ar";
  const greeting = isArabic
    ? `مرحبًا ${args.name ?? ""}`.trim()
    : `Hello ${args.name ?? ""}`.trim();
  const subject = isArabic
    ? "وثّق بريدك الإلكتروني - مياه تلال"
    : "Verify your email - Telal Water";
  const text = isArabic
    ? [
        greeting,
        "",
        "اضغط الرابط التالي لتوثيق بريدك الإلكتروني وتفعيل حساب مياه تلال:",
        args.url,
        "",
        "إذا لم تنشئ هذا الحساب، يمكنك تجاهل الرسالة.",
      ].join("\n")
    : [
        greeting,
        "",
        "Open the link below to verify your email and activate your Telal Water account:",
        args.url,
        "",
        "If you did not create this account, you can ignore this message.",
      ].join("\n");
  return sendEmail({
    to: args.to,
    subject,
    idempotencyKey: `telal-verify-${args.to}-${new URL(args.url).searchParams.get("token") ?? "token"}`,
    text,
    html: `
      <main dir="${isArabic ? "rtl" : "ltr"}" style="font-family:Arial,sans-serif;line-height:1.7;color:#08384d">
        <h2>${escapeHtml(greeting)}</h2>
        <p>${isArabic ? "وثّق بريدك الإلكتروني لتفعيل حساب مياه تلال." : "Verify your email to activate your Telal Water account."}</p>
        <p><a href="${escapeHtml(args.url)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#087fa7;color:#fff;text-decoration:none">${isArabic ? "توثيق البريد الإلكتروني" : "Verify email"}</a></p>
        <p>${isArabic ? "إذا لم تنشئ هذا الحساب، تجاهل الرسالة." : "If you did not create this account, ignore this message."}</p>
      </main>`,
  });
}

/** Confirmation sent to the customer after the order has been safely stored in MongoDB. */
export async function sendOrderConfirmationEmail(args: {
  to: string;
  orderNumber: string;
  customerName: string;
  totalSar: number;
  totalCases: number;
  itemLines: string[];
  locale: "ar" | "en";
}): Promise<SendResult> {
  const isArabic = args.locale === "ar";
  const text = isArabic
    ? [
        `شكرًا لك ${args.customerName}،`,
        "",
        `تم استلام طلبك رقم ${args.orderNumber}.`,
        "",
        ...args.itemLines,
        "",
        `عدد الكراتين: ${args.totalCases}`,
        `الإجمالي: ${formatSar(args.totalSar, "ar")} شامل ضريبة القيمة المضافة`,
        "التوصيل مجاني، والدفع عند الاستلام نقدًا أو ببطاقة مدى.",
        "",
        "سيتواصل معك فريقنا لتأكيد موعد التوصيل.",
        "مياه تلال",
      ].join("\n")
    : [
        `Thank you ${args.customerName},`,
        "",
        `We have received your order ${args.orderNumber}.`,
        "",
        ...args.itemLines,
        "",
        `Cases: ${args.totalCases}`,
        `Total: ${formatSar(args.totalSar, "en")} including VAT`,
        "Delivery is free, and payment is on delivery by cash or Mada card.",
        "",
        "Our team will contact you to confirm the delivery time.",
        "Telal Water",
      ].join("\n");
  const items = args.itemLines
    .map((line) => `<li style="margin-bottom:6px">${escapeHtml(line)}</li>`)
    .join("");

  return sendEmail({
    to: args.to,
    subject: isArabic
      ? `تأكيد طلبك ${args.orderNumber} - مياه تلال`
      : `Order confirmation ${args.orderNumber} - Telal Water`,
    idempotencyKey: `telal-confirm-${args.orderNumber}`,
    text,
    html: `
      <main dir="${isArabic ? "rtl" : "ltr"}" style="font-family:Arial,sans-serif;line-height:1.7;color:#08384d">
        <h2>${isArabic ? "تم استلام طلبك" : "Your order is confirmed"}</h2>
        <p>${escapeHtml(isArabic ? `شكرًا لك ${args.customerName}` : `Thank you ${args.customerName}`)}</p>
        <p><strong>${escapeHtml(args.orderNumber)}</strong></p>
        <ul>${items}</ul>
        <p><strong>${isArabic ? "عدد الكراتين" : "Cases"}:</strong> ${args.totalCases}</p>
        <p><strong>${isArabic ? "الإجمالي" : "Total"}:</strong> ${escapeHtml(formatSar(args.totalSar, args.locale))}</p>
        <p>${isArabic ? "التوصيل مجاني والدفع عند الاستلام." : "Delivery is free and payment is on delivery."}</p>
      </main>`,
  });
}

type InternalOrder = {
  orderNumber: string;
  locale: "ar" | "en";
  customerCategory: string | { code: string };
  paymentMethod: "cash" | "debit";
  customer: { fullName: string; email: string; phone: string };
  delivery: { city: string; district: string; address: string; locationUrl: string };
  items: Array<{
    productName: { ar: string; en: string };
    sizeMl: number;
    quantity: number;
    lineTotal: number;
  }>;
  totals: { total: number; totalCases: number };
};

/** Internal new-order alert sent to a.zaky@telalwater.com by default. */
export async function sendOrderNotificationEmail(order: InternalOrder): Promise<SendResult> {
  const recipient =
    process.env.ORDER_NOTIFICATION_EMAIL?.trim() || DEFAULT_ORDER_RECIPIENT;
  const category =
    typeof order.customerCategory === "string"
      ? order.customerCategory
      : order.customerCategory.code;
  const itemLines = order.items.map(
    (item) =>
      `${item.productName.ar} - ${item.sizeMl} مل - ${item.quantity} كرتون - ${formatSar(item.lineTotal, "ar")}`,
  );
  const text = [
    `طلب جديد: ${order.orderNumber}`,
    `الفئة: ${category}`,
    `العميل: ${order.customer.fullName}`,
    `الجوال: ${order.customer.phone}`,
    `البريد: ${order.customer.email}`,
    `العنوان: ${order.delivery.city} - ${order.delivery.district} - ${order.delivery.address}`,
    `الموقع: ${order.delivery.locationUrl}`,
    "",
    ...itemLines,
    "",
    `عدد الكراتين: ${order.totals.totalCases}`,
    `الإجمالي: ${formatSar(order.totals.total, "ar")} شامل الضريبة`,
    `الدفع: ${order.paymentMethod === "cash" ? "نقدًا" : "بطاقة مدى عند الاستلام"}`,
  ].join("\n");
  const rows = order.items
    .map(
      (item) => `
        <tr>
          <td style="padding:8px;border-bottom:1px solid #d7e8ee">${escapeHtml(item.productName.ar)}</td>
          <td style="padding:8px;border-bottom:1px solid #d7e8ee">${item.sizeMl} مل</td>
          <td style="padding:8px;border-bottom:1px solid #d7e8ee">${item.quantity}</td>
          <td style="padding:8px;border-bottom:1px solid #d7e8ee">${escapeHtml(formatSar(item.lineTotal, "ar"))}</td>
        </tr>`,
    )
    .join("");

  return sendEmail({
    to: recipient,
    subject: `طلب جديد ${order.orderNumber} - مياه تلال`,
    idempotencyKey: `telal-internal-${order.orderNumber}`,
    text,
    html: `
      <main dir="rtl" style="font-family:Arial,sans-serif;line-height:1.7;color:#08384d">
        <h2>طلب جديد ${escapeHtml(order.orderNumber)}</h2>
        <p><strong>العميل:</strong> ${escapeHtml(order.customer.fullName)}<br />
        <strong>الفئة:</strong> ${escapeHtml(category)}<br />
        <strong>الجوال:</strong> ${escapeHtml(order.customer.phone)}<br />
        <strong>البريد:</strong> ${escapeHtml(order.customer.email)}</p>
        <p><strong>العنوان:</strong> ${escapeHtml(`${order.delivery.city} - ${order.delivery.district} - ${order.delivery.address}`)}<br />
        <a href="${escapeHtml(order.delivery.locationUrl)}">فتح الموقع</a></p>
        <table style="width:100%;border-collapse:collapse"><tbody>${rows}</tbody></table>
        <p><strong>عدد الكراتين:</strong> ${order.totals.totalCases}<br />
        <strong>الإجمالي:</strong> ${escapeHtml(formatSar(order.totals.total, "ar"))} شامل الضريبة<br />
        <strong>الدفع:</strong> ${order.paymentMethod === "cash" ? "نقدًا" : "بطاقة مدى عند الاستلام"}</p>
      </main>`,
  });
}
