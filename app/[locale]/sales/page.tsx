import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentSession, canViewAllOrders } from "@/app/lib/authz";
import { findOrders, orderSummary } from "@/app/lib/reports";
import { formatSar, normalizeLocale } from "@/app/lib/catalog";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const isArabic = normalizeLocale(locale) === "ar";
  return { title: { absolute: isArabic ? "لوحة المبيعات | مياه تلال" : "Sales | Telal Water" } };
}

const STATUS_LABEL: Record<string, { ar: string; en: string }> = {
  new: { ar: "جديد", en: "New" },
  confirmed: { ar: "مؤكد", en: "Confirmed" },
  preparing: { ar: "قيد التجهيز", en: "Preparing" },
  out_for_delivery: { ar: "قيد التوصيل", en: "Out for delivery" },
  delivered: { ar: "تم التسليم", en: "Delivered" },
  cancelled: { ar: "ملغي", en: "Cancelled" },
};

export default async function SalesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale: localeParam } = await params;
  const locale = normalizeLocale(localeParam);
  const isArabic = locale === "ar";

  // The redirect is a convenience for humans; the API routes re-check independently.
  const user = await getCurrentSession();
  if (!user) redirect(`/${locale}/login`);
  if (!canViewAllOrders(user)) redirect(`/${locale}`);

  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  const [summary, orders] = await Promise.all([
    orderSummary(),
    findOrders({
      status: one(sp.status),
      category: one(sp.category),
      payment: one(sp.payment),
      search: one(sp.q),
      limit: 50,
    }),
  ]);

  const fmtDate = (d: Date) =>
    new Intl.DateTimeFormat(isArabic ? "ar-SA" : "en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Riyadh",
    }).format(d);

  return (
    <section className="staff-page">
      <div className="staff-header">
        <div>
          <p className="eyebrow">{isArabic ? "المبيعات" : "Sales"}</p>
          <h1>{isArabic ? "الطلبات" : "Orders"}</h1>
          <p>{isArabic ? "عرض للقراءة فقط لجميع طلبات العملاء." : "Read-only view of every customer order."}</p>
        </div>
        {/* Plain link, not fetch: the browser handles the download and the same filters apply. */}
        <a
          className="secondary-button"
          href={`/api/staff/orders/export?${new URLSearchParams(
            Object.entries({ status: one(sp.status), category: one(sp.category), q: one(sp.q) }).filter(
              (e): e is [string, string] => Boolean(e[1]),
            ),
          )}`}
        >
          <Download size={16} /> {isArabic ? "تصدير CSV" : "Export CSV"}
        </a>
      </div>

      <div className="stat-row">
        <div className="stat-card"><span>{isArabic ? "طلبات اليوم" : "Orders today"}</span><strong>{summary.today}</strong></div>
        <div className="stat-card"><span>{isArabic ? "إجمالي الطلبات" : "Total orders"}</span><strong>{summary.total}</strong></div>
        <div className="stat-card"><span>{isArabic ? "إجمالي الكراتين" : "Total cases"}</span><strong>{summary.cases}</strong></div>
        <div className="stat-card"><span>{isArabic ? "إجمالي القيمة" : "Total value"}</span><strong>{formatSar(summary.revenue, locale)}</strong></div>
      </div>

      <form className="staff-toolbar" method="get">
        <input type="search" name="q" defaultValue={one(sp.q) ?? ""} placeholder={isArabic ? "بحث برقم الطلب أو الاسم أو الجوال" : "Search order number, name or mobile"} aria-label={isArabic ? "بحث" : "Search"} />
        <select name="status" defaultValue={one(sp.status) ?? ""} aria-label={isArabic ? "الحالة" : "Status"}>
          <option value="">{isArabic ? "كل الحالات" : "All statuses"}</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v[locale]}</option>)}
        </select>
        <select name="category" defaultValue={one(sp.category) ?? ""} aria-label={isArabic ? "الفئة" : "Category"}>
          <option value="">{isArabic ? "كل الفئات" : "All categories"}</option>
          <option value="home">{isArabic ? "منازل" : "Homes"}</option>
          <option value="mosque">{isArabic ? "مساجد" : "Mosques"}</option>
          <option value="restaurant">{isArabic ? "مطاعم" : "Restaurants"}</option>
          <option value="hotel">{isArabic ? "فنادق" : "Hotels"}</option>
        </select>
        <button className="secondary-button" type="submit">{isArabic ? "تصفية" : "Filter"}</button>
      </form>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>{isArabic ? "رقم الطلب" : "Order"}</th>
              <th>{isArabic ? "التاريخ" : "Date"}</th>
              <th>{isArabic ? "العميل" : "Customer"}</th>
              <th>{isArabic ? "المدينة" : "City"}</th>
              <th>{isArabic ? "الكراتين" : "Cases"}</th>
              <th>{isArabic ? "الإجمالي" : "Total"}</th>
              <th>{isArabic ? "الحالة" : "Status"}</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr><td className="empty-state-row" colSpan={7}>{isArabic ? "لا توجد طلبات مطابقة بعد." : "No matching orders yet."}</td></tr>
            ) : (
              orders.map((o) => (
                <tr key={o.orderNumber}>
                  <td dir="ltr"><Link href={`/${locale}/sales/orders/${encodeURIComponent(o.orderNumber)}`}>{o.orderNumber}</Link></td>
                  <td>{fmtDate(o.createdAt)}</td>
                  <td>{o.customerName}<br /><small dir="ltr">{o.customerPhone}</small></td>
                  <td>{o.city}</td>
                  <td>{o.totalCases}</td>
                  <td>{formatSar(o.total, locale)}</td>
                  <td><span className="status-pill">{STATUS_LABEL[o.status]?.[locale] ?? o.status}</span></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
