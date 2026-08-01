import type { Metadata } from "next";
import { Boxes, Layers3, PackageCheck, Plus } from "lucide-react";
import { redirect } from "next/navigation";
import { canManageProducts, getCurrentSession } from "@/app/lib/authz";
import { normalizeLocale } from "@/app/lib/catalog";
import { withDb } from "@/app/lib/mongo";
import { DashboardPanel, DashboardShell, DashboardStat, StatusBadge } from "@/app/components/dashboard-ui";
import { PendingLink } from "@/app/components/pending-link";
import { ProductStateControls } from "@/app/components/staff-admin";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const isArabic = normalizeLocale(locale) === "ar";
  return { title: { absolute: isArabic ? "إدارة المنتجات | مياه تلال" : "Product workspace | Telal Water" } };
}

export default async function AdminProductsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: localeParam } = await params;
  const locale = normalizeLocale(localeParam);
  const isArabic = locale === "ar";
  const user = await getCurrentSession();

  if (!user) redirect(`/${locale}/login`);
  if (!canManageProducts(user)) redirect(`/${locale}`);

  const products = await withDb((db) =>
    db.collection("products")
      .find({}, { projection: { slug: 1, name: 1, active: 1, variants: 1, archivedAt: 1, version: 1 } })
      .sort({ sortOrder: 1 })
      .toArray(),
  );
  const published = products.filter((product) => product.active && !product.archivedAt).length;
  const drafts = products.filter((product) => !product.active && !product.archivedAt).length;
  const variants = products.reduce((sum, product) => sum + (Array.isArray(product.variants) ? product.variants.length : 0), 0);

  return (
    <DashboardShell
      locale={locale}
      active="products"
      isAdmin
      title={isArabic ? "مساحة إدارة المنتجات" : "Product workspace"}
      description={isArabic ? "أضف المنتجات والأحجام والصور والأسعار، وتابع حالة النشر من مكان واحد." : "Create products, manage variants, images and pricing, and control publishing from one place."}
      userName={isArabic ? `مرحبًا، ${user.name}` : `Welcome, ${user.name}`}
      actions={(
        <PendingLink className="dashboard-primary-action" href={`/${locale}/admin/products/new`}>
          <Plus size={17} />
          {isArabic ? "إضافة منتج" : "Add product"}
        </PendingLink>
      )}
    >
      <div className="dashboard-stat-grid dashboard-stat-grid-three">
        <DashboardStat label={isArabic ? "المنتجات المنشورة" : "Published products"} value={published} icon={<PackageCheck size={21} />} tone="green" />
        <DashboardStat label={isArabic ? "المسودات" : "Draft products"} value={drafts} icon={<Boxes size={21} />} tone="gold" />
        <DashboardStat label={isArabic ? "إجمالي الأحجام" : "Total variants"} value={variants} icon={<Layers3 size={21} />} tone="cyan" />
      </div>

      <DashboardPanel
        title={isArabic ? "كتالوج المنتجات" : "Product catalog"}
        description={isArabic ? "افتح أي منتج للتعديل أو غيّر حالة نشره مباشرة." : "Open any product to edit it or change its publishing state directly."}
        actions={<span className="dashboard-count">{products.length} {isArabic ? "منتج" : "products"}</span>}
        className="dashboard-table-panel"
      >
        <div className="data-table-wrap">
          <table className="data-table dashboard-table">
            <thead>
              <tr>
                <th>{isArabic ? "المنتج" : "Product"}</th>
                <th>{isArabic ? "الأحجام" : "Variants"}</th>
                <th>{isArabic ? "الحالة" : "State"}</th>
                <th>{isArabic ? "إجراءات" : "Actions"}</th>
              </tr>
            </thead>
            <tbody>
              {products.length === 0 ? (
                <tr><td className="empty-state-row" colSpan={4}>{isArabic ? "لا توجد منتجات حتى الآن." : "No products yet."}</td></tr>
              ) : products.map((product) => (
                <tr key={String(product.slug)}>
                  <td>
                    <PendingLink className="dashboard-product-cell" href={`/${locale}/admin/products/${String(product.slug)}`}>
                      <span className="dashboard-product-thumb">
                        {product.variants?.[0]?.bottleImageUrl ? (
                          // R2 images are already served by the Worker, so another optimization hop is unnecessary.
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={String(product.variants[0].bottleImageUrl)} alt="" />
                        ) : <Boxes size={20} />}
                      </span>
                      <span><strong>{product.name?.[locale] ?? String(product.slug)}</strong><small dir="ltr">{String(product.slug)}</small></span>
                    </PendingLink>
                  </td>
                  <td>{Array.isArray(product.variants) ? product.variants.map((variant: { sizeMl: number }) => `${variant.sizeMl}${isArabic ? "مل" : "ml"}`).join(" · ") : "—"}</td>
                  <td>
                    <StatusBadge tone={product.archivedAt ? "muted" : product.active ? "success" : "warning"}>
                      {product.archivedAt ? (isArabic ? "مؤرشف" : "Archived") : product.active ? (isArabic ? "منشور" : "Published") : (isArabic ? "مسودة" : "Draft")}
                    </StatusBadge>
                  </td>
                  <td>
                    <ProductStateControls
                      slug={String(product.slug)}
                      version={Number(product.version ?? 1)}
                      active={Boolean(product.active)}
                      archived={Boolean(product.archivedAt)}
                      locale={locale}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DashboardPanel>
    </DashboardShell>
  );
}
