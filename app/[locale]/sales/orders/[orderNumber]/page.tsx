import type { Metadata } from "next";
import { PendingLink } from "@/app/components/pending-link";
import { notFound, redirect } from "next/navigation";
import { getCurrentSession, canViewAllOrders } from "@/app/lib/authz";
import { withDb } from "@/app/lib/mongo";
import { formatSar, normalizeLocale } from "@/app/lib/catalog";

export const metadata: Metadata = { title: { absolute: "Order | Telal Water" } };

export default async function OrderDetailPage({
  params,
}: { params: Promise<{ locale: string; orderNumber: string }> }) {
  const { locale: localeParam, orderNumber } = await params;
  const locale = normalizeLocale(localeParam);
  const isArabic = locale === "ar";

  const user = await getCurrentSession();
  if (!user) redirect(`/${locale}/login`);
  if (!canViewAllOrders(user)) redirect(`/${locale}`);

  const order = await withDb((db) =>
    db.collection("orders").findOne({ orderNumber }, { projection: { _id: 0 } }),
  );
  if (!order) notFound();

  const items = Array.isArray(order.items) ? order.items : [];
  const fmt = (d: unknown) =>
    new Intl.DateTimeFormat(isArabic ? "ar" : "en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Riyadh" })
      .format(d instanceof Date ? d : new Date(String(d)));

  return (
    <section className="staff-page">
      <div className="staff-header">
        <div>
          <p className="eyebrow">{isArabic ? "تفاصيل الطلب" : "Order detail"}</p>
          <h1 dir="ltr">{String(order.orderNumber)}</h1>
          <p>{fmt(order.createdAt)}</p>
        </div>
        <PendingLink className="secondary-button" href={`/${locale}/sales`}>{isArabic ? "كل الطلبات" : "All orders"}</PendingLink>
      </div>

      <div className="detail-grid">
        <div className="panel">
          <h2>{isArabic ? "الأصناف" : "Items"}</h2>
          <div className="data-table-wrap" style={{ border: 0 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "المنتج" : "Product"}</th>
                  <th>SKU</th>
                  <th>{isArabic ? "الكمية" : "Qty"}</th>
                  <th>{isArabic ? "الإجمالي" : "Line total"}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it: Record<string, unknown>, i: number) => (
                  <tr key={i}>
                    <td>{String((it.productName as Record<string, string>)?.[locale] ?? it.sku ?? "")}</td>
                    <td dir="ltr">{String(it.sku ?? "")}</td>
                    <td>{Number(it.quantity ?? 0)}</td>
                    <td>{formatSar(Number(it.lineTotal ?? it.lineTotalHalalas ?? 0) / (it.lineTotalHalalas ? 100 : 1), locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <h2>{isArabic ? "العميل والتوصيل" : "Customer and delivery"}</h2>
          <dl className="kv">
            <dt>{isArabic ? "الاسم" : "Name"}</dt><dd>{String(order.customer?.fullName ?? "")}</dd>
            <dt>{isArabic ? "الجوال" : "Mobile"}</dt><dd dir="ltr">{String(order.customer?.phone ?? "")}</dd>
            <dt>{isArabic ? "البريد" : "Email"}</dt><dd dir="ltr">{String(order.customer?.email ?? "")}</dd>
            <dt>{isArabic ? "المدينة" : "City"}</dt><dd>{String(order.delivery?.city ?? "")}</dd>
            <dt>{isArabic ? "العنوان" : "Address"}</dt><dd>{String(order.delivery?.address ?? "")}</dd>
            <dt>{isArabic ? "الدفع" : "Payment"}</dt><dd>{String(order.paymentMethod ?? "")}</dd>
            <dt>{isArabic ? "الكراتين" : "Cases"}</dt><dd>{Number(order.totals?.totalCases ?? 0)}</dd>
            <dt>{isArabic ? "الإجمالي" : "Total"}</dt><dd>{formatSar(Number(order.totals?.total ?? 0), locale)}</dd>
            <dt>{isArabic ? "الحالة" : "Status"}</dt><dd><span className="status-pill">{String(order.status ?? "new")}</span></dd>
          </dl>
        </div>
      </div>
    </section>
  );
}
