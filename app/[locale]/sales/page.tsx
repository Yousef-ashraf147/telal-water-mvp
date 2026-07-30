import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  CircleDollarSign,
  Download,
  Mail,
  MessageCircle,
  PackageCheck,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import { redirect } from "next/navigation";
import { PendingLink } from "@/app/components/pending-link";
import { canViewAllOrders, getCurrentSession } from "@/app/lib/authz";
import { formatSar, normalizeLocale } from "@/app/lib/catalog";
import { findOrders, orderSummary } from "@/app/lib/reports";
import {
  DashboardPanel,
  DashboardShell,
  DashboardStat,
  StatusBadge,
} from "@/app/components/dashboard-ui";
import { OrderStatusControl } from "@/app/components/order-operations";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isArabic = normalizeLocale(locale) === "ar";
  return {
    title: {
      absolute: isArabic ? "لوحة المبيعات | مياه تلال" : "Sales | Telal Water",
    },
  };
}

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
  const user = await getCurrentSession();
  if (!user) redirect(`/${locale}/login`);
  if (!canViewAllOrders(user)) redirect(`/${locale}`);

  const sp = await searchParams;
  const one = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;
  const filters = {
    status: one(sp.status),
    category: one(sp.category),
    payment: one(sp.payment),
    search: one(sp.q),
    from: one(sp.from),
    to: one(sp.to),
    brand: one(sp.brand),
    sku: one(sp.sku),
    city: one(sp.city),
    district: one(sp.district),
    notification: one(sp.notification),
    page: Number(one(sp.page) ?? 1),
    pageSize: 25,
  };

  const [summary, orderPage] = await Promise.all([
    orderSummary(),
    findOrders(filters),
  ]);
  const filterParams = new URLSearchParams(
    Object.entries({
      status: filters.status,
      category: filters.category,
      payment: filters.payment,
      q: filters.search,
      from: filters.from,
      to: filters.to,
      brand: filters.brand,
      sku: filters.sku,
      city: filters.city,
      district: filters.district,
      notification: filters.notification,
    }).filter((entry): entry is [string, string] => Boolean(entry[1])),
  );
  const pageHref = (page: number) => {
    const next = new URLSearchParams(filterParams);
    next.set("page", String(page));
    return `/${locale}/sales?${next}`;
  };
  const fmtDate = (date: Date) =>
    new Intl.DateTimeFormat(isArabic ? "ar-SA" : "en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Riyadh",
    }).format(date);
  const activeFilterCount = [...filterParams.keys()].length;
  const notificationLabel = (status: string) => {
    const labels: Record<string, { ar: string; en: string }> = {
      sent: { ar: "تم الإرسال", en: "Sent" },
      pending: { ar: "قيد الانتظار", en: "Pending" },
      failed: { ar: "فشل الإرسال", en: "Failed" },
      skipped: { ar: "تم التخطي", en: "Skipped" },
    };
    return labels[status]?.[locale] ?? status;
  };

  return (
    <DashboardShell
      locale={locale}
      active="sales"
      isAdmin={user.role === "ADMIN"}
      title={isArabic ? "مركز عمليات الطلبات" : "Order operations"}
      description={isArabic ? "ابحث في الطلبات، راقب الإشعارات، وصدّر النتائج بسرعة." : "Search orders, monitor notifications and export results quickly."}
      userName={isArabic ? `${user.name} · فريق ${user.role === "ADMIN" ? "الإدارة" : "المبيعات"}` : `${user.name} · ${user.role === "ADMIN" ? "Admin" : "Sales team"}`}
      actions={(
        <>
          <Link
            className="dashboard-secondary-action"
            href={user.role === "ADMIN" ? `/${locale}/admin` : `/${locale}/account`}
          >
            <ArrowRight size={16} className={!isArabic ? "flip-icon" : ""} />
            {user.role === "ADMIN"
              ? isArabic
                ? "لوحة الإدارة"
                : "Admin"
              : isArabic
                ? "حسابي"
                : "My account"}
          </Link>
          <a
            className="dashboard-primary-action"
            href={`/api/staff/orders/export?${filterParams}`}
          >
            <Download size={16} />
            {isArabic ? "تصدير CSV" : "Export CSV"}
          </a>
        </>
      )}
    >
      <div className="dashboard-stat-grid">
        <DashboardStat
          label={isArabic ? "طلبات اليوم" : "Orders today"}
          value={summary.today}
          hint={isArabic ? "بتوقيت الرياض" : "Riyadh time"}
          icon={<CalendarDays size={21} />}
          tone="cyan"
        />
        <DashboardStat
          label={isArabic ? "إجمالي الطلبات" : "Total orders"}
          value={summary.total}
          hint={isArabic ? "منذ بدء التشغيل" : "All time"}
          icon={<ShoppingBag size={21} />}
          tone="blue"
        />
        <DashboardStat
          label={isArabic ? "إجمالي الكراتين" : "Total cases"}
          value={summary.cases}
          hint={isArabic ? "في جميع الطلبات" : "Across all orders"}
          icon={<PackageCheck size={21} />}
          tone="violet"
        />
        <DashboardStat
          label={isArabic ? "إجمالي القيمة" : "Total value"}
          value={formatSar(summary.revenue, locale)}
          hint={isArabic ? "شامل الضريبة" : "Tax included"}
          icon={<CircleDollarSign size={21} />}
          tone="green"
        />
      </div>

      <DashboardPanel className="sales-filter-panel">
        <form method="get">
          <div className="sales-filter-primary">
            <label className="sales-search-field">
              <Search size={18} aria-hidden="true" />
              <input type="search" name="q" defaultValue={filters.search ?? ""} placeholder={isArabic ? "ابحث برقم الطلب أو اسم العميل أو الجوال أو البريد" : "Search order, customer, mobile or email"} />
            </label>
            <select name="status" defaultValue={filters.status ?? ""} aria-label={isArabic ? "حالة الطلب" : "Order status"}>
              <option value="">{isArabic ? "كل حالات الطلب" : "All order statuses"}</option>
              {Object.entries(STATUS_LABEL).map(([key, label]) => <option key={key} value={key}>{label[locale]}</option>)}
            </select>
            <button className="dashboard-filter-submit" type="submit">
              <Search size={16} />
              {isArabic ? "عرض النتائج" : "Show results"}
            </button>
          </div>

          <details className="sales-advanced-filters" open={activeFilterCount > 2}>
            <summary>
              <span><SlidersHorizontal size={17} />{isArabic ? "فلاتر متقدمة" : "Advanced filters"}</span>
              <span className="dashboard-count">{activeFilterCount} {isArabic ? "نشط" : "active"}</span>
              <ChevronDown size={17} className="sales-filter-chevron" />
            </summary>
            <div className="sales-filter-grid">
              <label>
                <span>{isArabic ? "فئة العميل" : "Customer category"}</span>
                <select name="category" defaultValue={filters.category ?? ""}>
                  <option value="">{isArabic ? "كل الفئات" : "All categories"}</option>
                  {Object.entries(CATEGORY_LABEL).map(([key, label]) => <option key={key} value={key}>{label[locale]}</option>)}
                </select>
              </label>
              <label>
                <span>{isArabic ? "طريقة الدفع" : "Payment"}</span>
                <select name="payment" defaultValue={filters.payment ?? ""}>
                  <option value="">{isArabic ? "كل طرق الدفع" : "All payments"}</option>
                  <option value="cash">{isArabic ? "نقدًا" : "Cash"}</option>
                  <option value="debit">{isArabic ? "بطاقة مدى" : "Debit"}</option>
                </select>
              </label>
              <label>
                <span>{isArabic ? "حالة الإشعار" : "Notification"}</span>
                <select name="notification" defaultValue={filters.notification ?? ""}>
                  <option value="">{isArabic ? "كل حالات الإشعارات" : "All notification states"}</option>
                  <option value="sent">{isArabic ? "تم الإرسال" : "Sent"}</option>
                  <option value="pending">{isArabic ? "قيد الانتظار" : "Pending"}</option>
                  <option value="failed">{isArabic ? "فشل" : "Failed"}</option>
                  <option value="skipped">{isArabic ? "تم التخطي" : "Skipped"}</option>
                </select>
              </label>
              <label><span>{isArabic ? "من تاريخ" : "From date"}</span><input type="date" name="from" defaultValue={filters.from ?? ""} /></label>
              <label><span>{isArabic ? "إلى تاريخ" : "To date"}</span><input type="date" name="to" defaultValue={filters.to ?? ""} /></label>
              <label><span>{isArabic ? "العلامة التجارية" : "Brand"}</span><input name="brand" defaultValue={filters.brand ?? ""} placeholder={isArabic ? "مثال: تلال" : "e.g. Telal"} /></label>
              <label><span>SKU</span><input name="sku" defaultValue={filters.sku ?? ""} placeholder="SKU" dir="ltr" /></label>
              <label><span>{isArabic ? "المدينة" : "City"}</span><input name="city" defaultValue={filters.city ?? ""} placeholder={isArabic ? "مثال: الرياض" : "e.g. Riyadh"} /></label>
              <label><span>{isArabic ? "الحي" : "District"}</span><input name="district" defaultValue={filters.district ?? ""} placeholder={isArabic ? "اسم الحي" : "District name"} /></label>
            </div>
            <div className="sales-filter-actions">
              <button className="dashboard-filter-submit" type="submit">{isArabic ? "تطبيق الفلاتر" : "Apply filters"}</button>
              <Link className="dashboard-clear-link" href={`/${locale}/sales`}>{isArabic ? "مسح الكل" : "Clear all"}</Link>
            </div>
          </details>
        </form>
      </DashboardPanel>

      <DashboardPanel
        title={isArabic ? "قائمة الطلبات" : "Order queue"}
        description={isArabic ? "النتائج الأحدث أولاً، مع حالة وصول الإشعارات لكل طلب." : "Newest first, including delivery state for each notification channel."}
        actions={<span className="dashboard-count">{orderPage.total} {isArabic ? "طلب" : "orders"}</span>}
        className="dashboard-table-panel"
      >
        <div className="data-table-wrap">
          <table className="data-table dashboard-table sales-orders-table">
            <thead>
              <tr>
                <th>{isArabic ? "رقم الطلب" : "Order"}</th>
                <th>{isArabic ? "العميل" : "Customer"}</th>
                <th>{isArabic ? "التوصيل" : "Delivery"}</th>
                <th>{isArabic ? "الإجمالي" : "Total"}</th>
                <th>{isArabic ? "الإشعارات" : "Notifications"}</th>
                <th>{isArabic ? "الحالة" : "Status"}</th>
              </tr>
            </thead>
            <tbody>
              {orderPage.rows.length === 0 ? (
                <tr><td className="empty-state-row" colSpan={6}>{isArabic ? "لا توجد طلبات مطابقة للفلاتر الحالية." : "No orders match the current filters."}</td></tr>
              ) : orderPage.rows.map((order) => (
                <tr key={order.orderNumber}>
                  <td>
                    <PendingLink className="dashboard-order-link" href={`/${locale}/sales/orders/${encodeURIComponent(order.orderNumber)}`}>
                      <strong dir="ltr">{order.orderNumber}</strong>
                      <small>{fmtDate(order.createdAt)}</small>
                    </PendingLink>
                  </td>
                  <td>
                    <div className="dashboard-customer-cell">
                      <strong>{order.customerName}</strong>
                      <small dir="ltr">{order.customerPhone}</small>
                      <span>{CATEGORY_LABEL[order.categoryCode]?.[locale] ?? order.categoryCode}</span>
                    </div>
                  </td>
                  <td>
                    <div className="dashboard-location-cell">
                      <strong>{order.city || "—"}</strong>
                      <small>{order.district || "—"}</small>
                    </div>
                  </td>
                  <td>
                    <div className="dashboard-total-cell">
                      <strong>{formatSar(order.total, locale)}</strong>
                      <small>{order.totalCases} {isArabic ? "كرتون" : "cases"} · {order.paymentMethod === "cash" ? (isArabic ? "نقدًا" : "Cash") : (isArabic ? "مدى" : "Debit")}</small>
                    </div>
                  </td>
                  <td>
                    <div className="notification-statuses">
                      <span className={`notification-state is-${order.notifications.email}`} title={`${isArabic ? "بريد الشركة" : "Company email"}: ${notificationLabel(order.notifications.email)}`} aria-label={`${isArabic ? "بريد الشركة" : "Company email"}: ${notificationLabel(order.notifications.email)}`}><Mail size={15} /></span>
                      <span className={`notification-state is-${order.notifications.whatsapp}`} title={`WhatsApp: ${notificationLabel(order.notifications.whatsapp)}`} aria-label={`WhatsApp: ${notificationLabel(order.notifications.whatsapp)}`}><MessageCircle size={15} /></span>
                      <span className={`notification-state is-${order.notifications.customerEmail}`} title={`${isArabic ? "بريد العميل" : "Customer email"}: ${notificationLabel(order.notifications.customerEmail)}`} aria-label={`${isArabic ? "بريد العميل" : "Customer email"}: ${notificationLabel(order.notifications.customerEmail)}`}><UserRound size={15} /></span>
                    </div>
                  </td>
                  <td>
                    {["new", "contacted", "done"].includes(order.status) ? (
                      <OrderStatusControl
                        locale={locale}
                        orderNumber={order.orderNumber}
                        initialStatus={order.status}
                      />
                    ) : (
                      <StatusBadge tone={STATUS_TONE[order.status] ?? "neutral"}>
                        {STATUS_LABEL[order.status]?.[locale] ?? order.status}
                      </StatusBadge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DashboardPanel>

      <nav className="staff-pagination" aria-label={isArabic ? "صفحات الطلبات" : "Order pages"}>
        <PendingLink className={`dashboard-secondary-action${orderPage.page <= 1 ? " disabled" : ""}`} href={pageHref(Math.max(1, orderPage.page - 1))}>
          <ArrowRight size={16} />{isArabic ? "السابق" : "Previous"}
        </PendingLink>
        <span>{isArabic ? "صفحة" : "Page"} {orderPage.page} / {orderPage.totalPages} · {orderPage.total} {isArabic ? "طلب" : "orders"}</span>
        <PendingLink className={`dashboard-secondary-action${orderPage.page >= orderPage.totalPages ? " disabled" : ""}`} href={pageHref(Math.min(orderPage.totalPages, orderPage.page + 1))}>
          {isArabic ? "التالي" : "Next"}<ArrowLeft size={16} />
        </PendingLink>
      </nav>
    </DashboardShell>
  );
}
