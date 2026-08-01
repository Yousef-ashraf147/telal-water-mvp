import type { Metadata } from "next";
import { PendingLink } from "@/app/components/pending-link";
import { redirect } from "next/navigation";
import { getCurrentSession, canViewAllOrders, canManageProducts } from "@/app/lib/authz";
import { withDb } from "@/app/lib/mongo";
import { formatSar, normalizeLocale } from "@/app/lib/catalog";
import { SignOutButton } from "@/app/components/sign-out-button";
import { AccountDashboard } from "@/app/components/account-dashboard";
import { addressDto, databaseId } from "@/app/lib/customer-account";

const ORDER_STATUS_LABELS = {
  ar: {
    new: "جديد",
    contacted: "تم التواصل",
    done: "مكتمل",
    confirmed: "مؤكد",
    processing: "قيد التجهيز",
    out_for_delivery: "خرج للتوصيل",
    delivered: "تم التسليم",
    cancelled: "ملغي",
  },
  en: {
    new: "New",
    contacted: "Contacted",
    done: "Done",
    confirmed: "Confirmed",
    processing: "Processing",
    out_for_delivery: "Out for delivery",
    delivered: "Delivered",
    cancelled: "Cancelled",
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const isArabic = normalizeLocale(locale) === "ar";
  return { title: { absolute: isArabic ? "حسابي | مياه تلال" : "My account | Telal Water" } };
}

export default async function AccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: localeParam } = await params;
  const locale = normalizeLocale(localeParam);
  const isArabic = locale === "ar";

  const user = await getCurrentSession();
  if (!user) redirect(`/${locale}/login`);

  // All account data is scoped to this session's user id in one database connection.
  const { profile, addresses, orders } = await withDb(async (db) => {
    const [profile, addresses, orders] = await Promise.all([
      db.collection("users").findOne(
        { _id: (await databaseId(user.id)) as never },
        { projection: { name: 1, email: 1, phone: 1, emailVerified: 1 } },
      ),
      db.collection("customer_addresses").find({ userId: user.id }).sort({ isDefault: -1, updatedAt: -1 }).toArray(),
      db.collection("orders").find({ userId: user.id }, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(25).toArray(),
    ]);
    return { profile, addresses, orders };
  });

  return (
    <section className="staff-page account-page">
      <div className="staff-header account-page-header">
        <div className="account-page-identity">
          <p className="eyebrow">{isArabic ? "حسابي" : "My account"}</p>
          <h1>{user.name}</h1>
          <p dir="ltr">{user.email}</p>
        </div>
        <div className="account-page-actions">
          {canManageProducts(user) && <PendingLink className="secondary-button" href={`/${locale}/admin`}>{isArabic ? "لوحة الإدارة" : "Admin"}</PendingLink>}
          {canViewAllOrders(user) && <PendingLink className="secondary-button" href={`/${locale}/sales`}>{isArabic ? "لوحة المبيعات" : "Sales"}</PendingLink>}
          <SignOutButton locale={locale} />
        </div>
      </div>

      <AccountDashboard
        locale={locale}
        initialProfile={{
          name: String(profile?.name ?? user.name),
          email: String(profile?.email ?? user.email),
          phone: String(profile?.phone ?? user.phone ?? ""),
          emailVerified: Boolean(profile?.emailVerified),
        }}
        initialAddresses={addresses.map((address) => addressDto(address as Record<string, unknown>))}
      />

      <div className="account-orders-heading" id="account-orders">
        <div>
          <p className="eyebrow">{isArabic ? "سجل الطلبات" : "Order history"}</p>
          <h2>{isArabic ? "طلباتك الأخيرة" : "Your recent orders"}</h2>
        </div>
        <span>{orders.length}</span>
      </div>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>{isArabic ? "رقم الطلب" : "Order"}</th>
              <th>{isArabic ? "الكراتين" : "Cases"}</th>
              <th>{isArabic ? "الإجمالي" : "Total"}</th>
              <th>{isArabic ? "الحالة" : "Status"}</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr><td className="empty-state-row" colSpan={4}>{isArabic ? "لا توجد طلبات بعد." : "No orders yet."}</td></tr>
            ) : (
              orders.map((o) => {
                const status = String(o.status ?? "new");
                const labels = ORDER_STATUS_LABELS[locale];
                return (
                  <tr key={String(o.orderNumber)}>
                    <td dir="ltr" data-label={isArabic ? "رقم الطلب" : "Order"}>{String(o.orderNumber)}</td>
                    <td data-label={isArabic ? "الكراتين" : "Cases"}>{Number(o.totals?.totalCases ?? 0)}</td>
                    <td data-label={isArabic ? "الإجمالي" : "Total"}>{formatSar(Number(o.totals?.total ?? 0), locale)}</td>
                    <td data-label={isArabic ? "الحالة" : "Status"}>
                      <span className={`status-pill status-${status}`}>
                        {labels[status as keyof typeof labels] ?? status}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
