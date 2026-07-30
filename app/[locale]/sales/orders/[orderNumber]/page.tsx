import type { Metadata } from "next";
import {
  ArrowRight,
  Boxes,
  CreditCard,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ReceiptText,
  UserCheck,
} from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { PendingLink } from "@/app/components/pending-link";
import {
  DashboardPanel,
  DashboardShell,
  StatusBadge,
} from "@/app/components/dashboard-ui";
import { getCurrentSession, canViewAllOrders } from "@/app/lib/authz";
import { withDb } from "@/app/lib/mongo";
import { formatSar, normalizeLocale } from "@/app/lib/catalog";
import { OrderOperations } from "@/app/components/order-operations";

export const metadata: Metadata = { title: { absolute: "Order | Telal Water" } };

const STATUS_LABEL: Record<string, { ar: string; en: string }> = {
  new: { ar: "جديد", en: "New" },
  contacted: { ar: "تم التواصل مع العميل", en: "Customer contacted" },
  done: { ar: "مكتمل", en: "Done" },
  confirmed: { ar: "مؤكد", en: "Confirmed" },
  preparing: { ar: "قيد التجهيز", en: "Preparing" },
  out_for_delivery: { ar: "قيد التوصيل", en: "Out for delivery" },
  delivered: { ar: "تم التسليم", en: "Delivered" },
  cancelled: { ar: "ملغي", en: "Cancelled" },
};

const STATUS_TONE: Record<string, "new" | "info" | "warning" | "success" | "danger"> = {
  new: "new",
  contacted: "info",
  done: "success",
  confirmed: "info",
  preparing: "warning",
  out_for_delivery: "info",
  delivered: "success",
  cancelled: "danger",
};

const CATEGORY_LABEL: Record<string, { ar: string; en: string }> = {
  home: { ar: "منازل", en: "Homes" },
  mosque: { ar: "مساجد", en: "Mosques" },
  restaurant: { ar: "مطاعم", en: "Restaurants" },
  hotel: { ar: "فنادق", en: "Hotels" },
};

function safeHttpUrl(value: unknown): string | null {
  try {
    const url = new URL(String(value ?? ""));
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export default async function OrderDetailPage({
  params,
}: { params: Promise<{ locale: string; orderNumber: string }> }) {
  const { locale: localeParam, orderNumber } = await params;
  const locale = normalizeLocale(localeParam);
  const isArabic = locale === "ar";

  const user = await getCurrentSession();
  if (!user) redirect(`/${locale}/login`);
  if (!canViewAllOrders(user)) redirect(`/${locale}`);

  const { order, events } = await withDb(async (db) => {
    const [order, events] = await Promise.all([
      db.collection("orders").findOne({ orderNumber }, { projection: { _id: 0 } }),
      db.collection("order_events").find({ orderId: orderNumber }, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(100).toArray(),
    ]);
    return { order, events };
  });
  if (!order) notFound();

  const items = Array.isArray(order.items) ? order.items : [];
  const fmt = (d: unknown) =>
    new Intl.DateTimeFormat(isArabic ? "ar-SA" : "en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Riyadh" })
      .format(d instanceof Date ? d : new Date(String(d)));
  const status = String(order.status ?? "new");
  const categoryCode = String(order.customerCategory?.code ?? order.customerCategory ?? "");
  const locationUrl = safeHttpUrl(order.delivery?.locationUrl);
  const total = Number(order.totals?.totalHalalas ?? 0) / 100 || Number(order.totals?.total ?? 0);
  const notificationRows = [
    {
      key: "email",
      icon: Mail,
      label: isArabic ? "بريد الشركة" : "Company email",
      value: order.notifications?.email,
    },
    {
      key: "whatsapp",
      icon: MessageCircle,
      label: "WhatsApp",
      value: order.notifications?.whatsapp,
    },
    {
      key: "customerEmail",
      icon: UserCheck,
      label: isArabic ? "بريد العميل" : "Customer email",
      value: order.notifications?.customerEmail,
    },
  ];
  const notificationCopy: Record<string, { ar: string; en: string }> = {
    sent: { ar: "تم الإرسال", en: "Sent" },
    pending: { ar: "قيد الانتظار", en: "Pending" },
    failed: { ar: "فشل الإرسال", en: "Failed" },
    skipped: { ar: "تم التخطي", en: "Skipped" },
  };

  return (
    <DashboardShell
      locale={locale}
      active="sales"
      isAdmin={user.role === "ADMIN"}
      title={isArabic ? "تفاصيل الطلب" : "Order details"}
      description={fmt(order.createdAt)}
      userName={String(order.orderNumber)}
      actions={(
        <PendingLink className="dashboard-secondary-action" href={`/${locale}/sales`}>
          <ArrowRight size={16} className={!isArabic ? "flip-icon" : ""} />
          {isArabic ? "العودة للطلبات" : "Back to orders"}
        </PendingLink>
      )}
    >
      <div className="order-summary-strip">
        <div>
          <small>{isArabic ? "الحالة" : "Status"}</small>
          <StatusBadge tone={STATUS_TONE[status] ?? "neutral"}>
            {STATUS_LABEL[status]?.[locale] ?? status}
          </StatusBadge>
        </div>
        <div>
          <small>{isArabic ? "فئة العميل" : "Customer category"}</small>
          <strong>{(CATEGORY_LABEL[categoryCode]?.[locale] ?? categoryCode) || "—"}</strong>
        </div>
        <div>
          <small>{isArabic ? "عدد الكراتين" : "Cases"}</small>
          <strong>{Number(order.totals?.totalCases ?? 0)}</strong>
        </div>
        <div>
          <small>{isArabic ? "الإجمالي" : "Total"}</small>
          <strong>{formatSar(total, locale)}</strong>
        </div>
      </div>

      <div className="order-detail-layout">
        <DashboardPanel
          title={isArabic ? "الأصناف المطلوبة" : "Order items"}
          description={isArabic ? "لقطة الأسعار والمنتجات وقت إنشاء الطلب." : "Product and pricing snapshot captured when the order was placed."}
          actions={<span className="dashboard-count"><Boxes size={15} /> {items.length}</span>}
          className="dashboard-table-panel order-items-panel"
        >
          <div className="data-table-wrap">
            <table className="data-table dashboard-table">
              <thead>
                <tr>
                  <th>{isArabic ? "المنتج" : "Product"}</th>
                  <th>SKU</th>
                  <th>{isArabic ? "السعر" : "Unit price"}</th>
                  <th>{isArabic ? "الكمية" : "Qty"}</th>
                  <th>{isArabic ? "الإجمالي" : "Line total"}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item: Record<string, unknown>, index: number) => {
                  const unitPrice = Number(item.unitPriceHalalas ?? 0) / 100 || Number(item.unitPrice ?? 0);
                  const lineTotal = Number(item.lineTotalHalalas ?? 0) / 100 || Number(item.lineTotal ?? 0);
                  return (
                    <tr key={`${String(item.sku ?? "")}-${index}`}>
                      <td>
                        <div className="dashboard-entity-cell">
                          <strong>{String((item.productName as Record<string, string>)?.[locale] ?? item.sku ?? "")}</strong>
                          <small dir="ltr">{String(item.brandSlug ?? item.brand ?? "")}</small>
                        </div>
                      </td>
                      <td dir="ltr">{String(item.sku ?? "")}</td>
                      <td>{formatSar(unitPrice, locale)}</td>
                      <td><strong>{Number(item.quantity ?? 0)}</strong></td>
                      <td><strong>{formatSar(lineTotal, locale)}</strong></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </DashboardPanel>

        <div className="order-side-stack">
          <DashboardPanel title={isArabic ? "العميل" : "Customer"} className="order-info-panel">
            <div className="order-contact-card">
              <span>{String(order.customer?.fullName ?? "?").charAt(0).toUpperCase()}</span>
              <div>
                <strong>{String(order.customer?.fullName ?? "")}</strong>
                <small>{order.userId ? (isArabic ? "حساب عميل مرتبط" : "Linked customer account") : (isArabic ? "طلب زائر" : "Guest order")}</small>
              </div>
            </div>
            <dl className="dashboard-kv">
              <dt><Phone size={15} />{isArabic ? "الجوال" : "Mobile"}</dt>
              <dd dir="ltr">{String(order.customer?.phone ?? "")}</dd>
              <dt><Mail size={15} />{isArabic ? "البريد" : "Email"}</dt>
              <dd dir="ltr">{String(order.customer?.email ?? "")}</dd>
            </dl>
          </DashboardPanel>

          <DashboardPanel title={isArabic ? "التوصيل والدفع" : "Delivery and payment"} className="order-info-panel">
            <dl className="dashboard-kv">
              <dt><MapPin size={15} />{isArabic ? "الموقع" : "Location"}</dt>
              <dd>
                <strong>{String(order.delivery?.city ?? "")} · {String(order.delivery?.district ?? "")}</strong>
                <span>{String(order.delivery?.address ?? "")}</span>
                {locationUrl && (
                  <a href={locationUrl} target="_blank" rel="noreferrer">
                    {isArabic ? "فتح الخريطة" : "Open map"} <ExternalLink size={13} />
                  </a>
                )}
              </dd>
              <dt><CreditCard size={15} />{isArabic ? "الدفع" : "Payment"}</dt>
              <dd>{String(order.paymentMethod ?? "") === "cash" ? (isArabic ? "نقدًا عند الاستلام" : "Cash on delivery") : (isArabic ? "بطاقة مدى" : "Debit card")}</dd>
              {order.delivery?.notes && (
                <>
                  <dt><ReceiptText size={15} />{isArabic ? "ملاحظات" : "Notes"}</dt>
                  <dd>{String(order.delivery.notes)}</dd>
                </>
              )}
            </dl>
          </DashboardPanel>
        </div>
      </div>

      <OrderOperations
        locale={locale}
        orderNumber={String(order.orderNumber)}
        initialStatus={status}
        initialEvents={events.map((event) => ({
          type: String(event.type ?? ""),
          previousStatus: event.previousStatus ? String(event.previousStatus) : null,
          status: String(event.status ?? "new"),
          note: event.note ? String(event.note) : null,
          actorName: String(event.actorName ?? event.actorEmail ?? ""),
          actorRole: String(event.actorRole ?? ""),
          createdAt: (event.createdAt instanceof Date ? event.createdAt : new Date(String(event.createdAt))).toISOString(),
        }))}
      />

      <DashboardPanel
        title={isArabic ? "حالة الإشعارات" : "Notification delivery"}
        description={isArabic ? "نتيجة إرسال تأكيد الطلب إلى الشركة والعميل." : "Delivery outcome for company and customer order confirmations."}
      >
        <div className="notification-detail-grid">
          {notificationRows.map(({ key, icon: Icon, label, value }) => {
            const notificationStatus = String(value?.status ?? "pending");
            return (
              <article key={key} className={`notification-detail is-${notificationStatus}`}>
                <span><Icon size={19} /></span>
                <div>
                  <small>{label}</small>
                  <strong>{notificationCopy[notificationStatus]?.[locale] ?? notificationStatus}</strong>
                  {value?.lastError && <p>{String(value.lastError)}</p>}
                </div>
              </article>
            );
          })}
        </div>
      </DashboardPanel>
    </DashboardShell>
  );
}
