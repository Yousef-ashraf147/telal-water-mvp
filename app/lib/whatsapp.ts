import type { SendResult } from "@/app/lib/notifications";
import { formatSar } from "@/app/lib/catalog";

type WhatsAppOrder = {
  orderNumber: string;
  customerCategory: string | { code: string };
  customer: { fullName: string; phone: string };
  delivery: { city: string; district: string; address: string; locationUrl: string };
  items: Array<{ productName: { ar: string }; sizeMl: number; quantity: number }>;
  totals: { total: number };
};

export async function sendWhatsAppNotification(order: WhatsAppOrder): Promise<SendResult> {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const recipient = process.env.WHATSAPP_NOTIFICATION_TO;
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME;
  const graphVersion = process.env.WHATSAPP_GRAPH_VERSION;
  if (!phoneNumberId || !accessToken || !recipient || !templateName || !graphVersion) {
    return { status: "skipped", error: "WhatsApp environment is incomplete" };
  }

  try {
    const itemSummary = order.items
      .map((item) => `${item.productName.ar} ${item.sizeMl}مل × ${item.quantity}`)
      .join("، ");
    const category =
      typeof order.customerCategory === "string"
        ? order.customerCategory
        : order.customerCategory.code;
    const response = await fetch(
      `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: recipient.replace(/\D/g, ""),
          type: "template",
          template: {
            name: templateName,
            language: { code: "ar" },
            components: [
              {
                type: "body",
                parameters: [
                  order.orderNumber,
                  category,
                  order.customer.fullName,
                  order.customer.phone,
                  `${order.delivery.city} - ${order.delivery.district} - ${order.delivery.address}`,
                  order.delivery.locationUrl,
                  itemSummary,
                  formatSar(order.totals.total, "ar"),
                ].map((text) => ({ type: "text", text })),
              },
            ],
          },
        }),
      },
    );
    const body = (await response.json()) as {
      messages?: Array<{ id: string }>;
      error?: { message?: string };
    };
    if (!response.ok) {
      return {
        status: "failed",
        provider: "whatsapp",
        error: (body.error?.message || `WhatsApp rejected the message (${response.status})`).slice(0, 250),
      } as SendResult;
    }
    return {
      status: "sent",
      provider: "whatsapp",
      providerId: body.messages?.[0]?.id,
    } as SendResult;
  } catch (error) {
    return {
      status: "failed",
      provider: "whatsapp",
      error: error instanceof Error ? error.message.slice(0, 250) : "Unknown WhatsApp error",
    } as SendResult;
  }
}
