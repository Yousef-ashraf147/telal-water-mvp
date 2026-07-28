/**
 * Outbound email. Every function degrades to a logged no-op when credentials are absent, so a
 * missing RESEND_API_KEY can never turn a successful signup or order into a 500.
 */

type SendResult = { status: "sent" | "skipped" | "failed"; providerId?: string; error?: string };

function config() {
  return { apiKey: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM };
}

async function send(args: {
  to: string;
  subject: string;
  text: string;
  idempotencyKey?: string;
}): Promise<SendResult> {
  const { apiKey, from } = config();
  if (!apiKey || !from) {
    // Deliberately not an error. Local and preview environments have no mail credentials, and
    // the caller's operation is still valid without the email.
    console.warn(`[email] skipped "${args.subject}" — RESEND_API_KEY/EMAIL_FROM not configured`);
    return { status: "skipped", error: "Email environment is incomplete" };
  }
  try {
    const { Resend } = await import("resend");
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send(
      { from, to: [args.to], subject: args.subject, text: args.text },
      args.idempotencyKey ? { idempotencyKey: args.idempotencyKey } : undefined,
    );
    if (error) return { status: "failed", error: error.message };
    return { status: "sent", providerId: data?.id };
  } catch (error) {
    return { status: "failed", error: error instanceof Error ? error.message : "Unknown error" };
  }
}

export async function sendPasswordResetEmail(args: {
  to: string;
  name?: string;
  url: string;
  locale: "ar" | "en";
}): Promise<SendResult> {
  const isArabic = args.locale === "ar";
  return send({
    to: args.to,
    subject: isArabic ? "إعادة تعيين كلمة المرور - مياه تلال" : "Reset your password - Telal Water",
    text: isArabic
      ? [
          `مرحبًا ${args.name ?? ""}`.trim(),
          "",
          "وصلنا طلب لإعادة تعيين كلمة المرور الخاصة بحسابك في مياه تلال.",
          "افتح الرابط التالي لاختيار كلمة مرور جديدة. الرابط صالح لمدة ساعة واحدة:",
          args.url,
          "",
          "إذا لم تطلب ذلك، تجاهل هذه الرسالة ولن يتغيّر أي شيء.",
        ].join("\n")
      : [
          `Hello ${args.name ?? ""}`.trim(),
          "",
          "We received a request to reset the password for your Telal Water account.",
          "Open the link below to choose a new password. It is valid for one hour:",
          args.url,
          "",
          "If you did not request this, ignore this email and nothing will change.",
        ].join("\n"),
  });
}

/** Confirmation to the customer. Separate from the internal new-order alert to the team. */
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
  return send({
    to: args.to,
    subject: isArabic
      ? `تأكيد طلبك ${args.orderNumber} - مياه تلال`
      : `Order confirmation ${args.orderNumber} - Telal Water`,
    // Keyed on the order number so a checkout retry cannot send a second copy.
    idempotencyKey: `telal-confirm-${args.orderNumber}`,
    text: isArabic
      ? [
          `شكرًا لك ${args.customerName}،`,
          "",
          `تم استلام طلبك رقم ${args.orderNumber}.`,
          "",
          ...args.itemLines,
          "",
          `عدد الكراتين: ${args.totalCases}`,
          `الإجمالي: ${args.totalSar} ر.س شامل ضريبة القيمة المضافة`,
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
          `Total: SAR ${args.totalSar} including VAT`,
          "Delivery is free, and payment is on delivery by cash or Mada card.",
          "",
          "Our team will contact you to confirm the delivery time.",
          "Telal Water",
        ].join("\n"),
  });
}
