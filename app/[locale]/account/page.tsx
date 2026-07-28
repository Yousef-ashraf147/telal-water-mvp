import type { Metadata } from "next";
import { PendingLink } from "@/app/components/pending-link";
import { redirect } from "next/navigation";
import { getCurrentSession, canViewAllOrders, canManageProducts } from "@/app/lib/authz";
import { withDb } from "@/app/lib/mongo";
import { formatSar, normalizeLocale } from "@/app/lib/catalog";
import { SignOutButton } from "@/app/components/sign-out-button";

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

  // Scoped to this user's own id - a customer can never read another customer's orders.
  const orders = await withDb((db) =>
    db
      .collection("orders")
      .find({ userId: user.id }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(25)
      .toArray(),
  );

  return (
    <section className="staff-page">
      <div className="staff-header">
        <div>
          <p className="eyebrow">{isArabic ? "حسابي" : "My account"}</p>
          <h1>{user.name}</h1>
          <p dir="ltr">{user.email}</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {canManageProducts(user) && <PendingLink className="secondary-button" href={`/${locale}/admin`}>{isArabic ? "لوحة الإدارة" : "Admin"}</PendingLink>}
          {canViewAllOrders(user) && <PendingLink className="secondary-button" href={`/${locale}/sales`}>{isArabic ? "لوحة المبيعات" : "Sales"}</PendingLink>}
          <SignOutButton locale={locale} />
        </div>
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
              orders.map((o) => (
                <tr key={String(o.orderNumber)}>
                  <td dir="ltr">{String(o.orderNumber)}</td>
                  <td>{Number(o.totals?.totalCases ?? 0)}</td>
                  <td>{formatSar(Number(o.totals?.total ?? 0), locale)}</td>
                  <td><span className="status-pill">{String(o.status ?? "new")}</span></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
