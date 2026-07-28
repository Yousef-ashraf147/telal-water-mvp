import type { Metadata } from "next";
import { PendingLink } from "@/app/components/pending-link";
import { redirect } from "next/navigation";
import { getCurrentSession, canManageProducts } from "@/app/lib/authz";
import { catalogSummary, orderSummary } from "@/app/lib/reports";
import { withDb } from "@/app/lib/mongo";
import { formatSar, normalizeLocale } from "@/app/lib/catalog";
import { ProductStateControls } from "@/app/components/staff-admin";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const isArabic = normalizeLocale(locale) === "ar";
  return { title: { absolute: isArabic ? "لوحة الإدارة | مياه تلال" : "Admin | Telal Water" } };
}

export default async function AdminPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: localeParam } = await params;
  const locale = normalizeLocale(localeParam);
  const isArabic = locale === "ar";

  const user = await getCurrentSession();
  if (!user) redirect(`/${locale}/login`);
  if (!canManageProducts(user)) redirect(`/${locale}`);

  const [catalog, orders, products] = await Promise.all([
    catalogSummary(),
    orderSummary(),
    withDb((db) =>
      db
        .collection("products")
        .find({}, { projection: { slug: 1, name: 1, active: 1, variants: 1, archivedAt: 1, version: 1 } })
        .sort({ sortOrder: 1 })
        .toArray(),
    ),
  ]);

  return (
    <section className="staff-page">
      <div className="staff-header">
        <div>
          <p className="eyebrow">{isArabic ? "الإدارة" : "Admin"}</p>
          <h1>{isArabic ? "إدارة المتجر" : "Store management"}</h1>
          <p>{isArabic ? `مسجّل الدخول: ${user.name}` : `Signed in as ${user.name}`}</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <PendingLink className="primary-button" href={`/${locale}/admin/products/new`}>{isArabic ? "منتج جديد" : "New product"}</PendingLink>
          <PendingLink className="secondary-button" href={`/${locale}/admin/staff`}>{isArabic ? "المستخدمون" : "Users"}</PendingLink>
          <PendingLink className="secondary-button" href={`/${locale}/admin/audit`}>{isArabic ? "سجل التدقيق" : "Audit log"}</PendingLink>
          <PendingLink className="secondary-button" href={`/${locale}/sales`}>{isArabic ? "عرض الطلبات" : "View orders"}</PendingLink>
        </div>
      </div>

      <div className="stat-row">
        <div className="stat-card"><span>{isArabic ? "المنتجات" : "Products"}</span><strong>{catalog.products}</strong></div>
        <div className="stat-card"><span>{isArabic ? "العلامات" : "Brands"}</span><strong>{catalog.brands}</strong></div>
        <div className="stat-card"><span>{isArabic ? "العملاء" : "Customers"}</span><strong>{catalog.customers}</strong></div>
        <div className="stat-card"><span>{isArabic ? "إجمالي المبيعات" : "Total sales"}</span><strong>{formatSar(orders.revenue, locale)}</strong></div>
      </div>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>{isArabic ? "المنتج" : "Product"}</th>
              <th>{isArabic ? "المعرّف" : "Slug"}</th>
              <th>{isArabic ? "الأحجام" : "Variants"}</th>
              <th>{isArabic ? "الحالة" : "State"}</th>
              <th>{isArabic ? "إجراءات" : "Actions"}</th>
            </tr>
          </thead>
          <tbody>
            {products.length === 0 ? (
              <tr><td className="empty-state-row" colSpan={5}>{isArabic ? "لا توجد منتجات. شغّل npm run db:seed." : "No products. Run npm run db:seed."}</td></tr>
            ) : (
              products.map((p) => (
                <tr key={String(p.slug)}>
                  <td><PendingLink href={`/${locale}/admin/products/${String(p.slug)}`}>{p.name?.[locale] ?? String(p.slug)}</PendingLink></td>
                  <td dir="ltr">{String(p.slug)}</td>
                  <td>{Array.isArray(p.variants) ? p.variants.map((v: { sizeMl: number }) => `${v.sizeMl}${isArabic ? "مل" : "ml"}`).join(" · ") : "—"}</td>
                  <td>
                    <span className="status-pill">
                      {p.archivedAt ? (isArabic ? "مؤرشف" : "Archived") : p.active ? (isArabic ? "منشور" : "Published") : (isArabic ? "مسودة" : "Draft")}
                    </span>
                  </td>
                  <td>
                    <ProductStateControls
                      slug={String(p.slug)}
                      version={Number(p.version ?? 1)}
                      active={Boolean(p.active)}
                      archived={Boolean(p.archivedAt)}
                      locale={locale}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
