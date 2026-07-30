import type { Metadata } from "next";
import { Boxes, CircleDollarSign, PackageCheck, Plus, ShoppingBag, UsersRound } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentSession, canManageProducts } from "@/app/lib/authz";
import { catalogSummary, orderSummary } from "@/app/lib/reports";
import { withDb } from "@/app/lib/mongo";
import { formatSar, normalizeLocale } from "@/app/lib/catalog";
import { ProductStateControls } from "@/app/components/staff-admin";
import { PendingLink } from "@/app/components/pending-link";
import {
  DashboardPanel,
  DashboardShell,
  DashboardStat,
  StatusBadge,
} from "@/app/components/dashboard-ui";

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
  const publishedProducts = products.filter((product) => product.active && !product.archivedAt).length;

  return (
    <DashboardShell
      locale={locale}
      active="overview"
      isAdmin
      title={isArabic ? "مركز إدارة المتجر" : "Store control center"}
      description={isArabic ? "تابع الكتالوج والعملاء والطلبات من مساحة واحدة واضحة." : "Manage the catalog, customers and orders from one clear workspace."}
      userName={isArabic ? `مرحبًا، ${user.name}` : `Welcome, ${user.name}`}
      actions={(
        <PendingLink className="dashboard-primary-action" href={`/${locale}/admin/products/new`}>
          <Plus size={17} />
          {isArabic ? "إضافة منتج" : "Add product"}
        </PendingLink>
      )}
    >
      <div className="dashboard-stat-grid">
        <DashboardStat
          label={isArabic ? "المنتجات النشطة" : "Active products"}
          value={publishedProducts}
          hint={isArabic ? `من أصل ${catalog.products}` : `of ${catalog.products} total`}
          icon={<PackageCheck size={21} />}
          tone="cyan"
        />
        <DashboardStat
          label={isArabic ? "طلبات اليوم" : "Orders today"}
          value={orders.today}
          hint={isArabic ? `${orders.total} طلب إجمالاً` : `${orders.total} orders overall`}
          icon={<ShoppingBag size={21} />}
          tone="blue"
        />
        <DashboardStat
          label={isArabic ? "حسابات العملاء" : "Customer accounts"}
          value={catalog.customers}
          hint={isArabic ? `${catalog.staff} حسابات فريق` : `${catalog.staff} staff accounts`}
          icon={<UsersRound size={21} />}
          tone="violet"
        />
        <DashboardStat
          label={isArabic ? "إجمالي قيمة الطلبات" : "Lifetime order value"}
          value={formatSar(orders.revenue, locale)}
          hint={isArabic ? "شامل الضريبة" : "Tax included"}
          icon={<CircleDollarSign size={21} />}
          tone="green"
        />
      </div>

      <div className="dashboard-overview-grid">
        <DashboardPanel
          title={isArabic ? "اختصارات الإدارة" : "Admin shortcuts"}
          description={isArabic ? "الوصول السريع للمهام المتكررة." : "Jump directly to common operational tasks."}
          className="dashboard-shortcuts-panel"
        >
          <div className="dashboard-shortcuts">
            <PendingLink href={`/${locale}/admin/products/new`}>
              <span><Plus size={19} /></span>
              <div><strong>{isArabic ? "منتج جديد" : "New product"}</strong><small>{isArabic ? "أضف الأحجام والأسعار والصور" : "Add variants, prices and images"}</small></div>
            </PendingLink>
            <PendingLink href={`/${locale}/sales`}>
              <span><ShoppingBag size={19} /></span>
              <div><strong>{isArabic ? "مراجعة الطلبات" : "Review orders"}</strong><small>{isArabic ? "الفلاتر والتصدير وحالة الإشعارات" : "Filters, exports and notifications"}</small></div>
            </PendingLink>
            <PendingLink href={`/${locale}/admin/staff`}>
              <span><UsersRound size={19} /></span>
              <div><strong>{isArabic ? "إدارة الصلاحيات" : "Manage access"}</strong><small>{isArabic ? "الأدوار والحسابات النشطة" : "Roles and account status"}</small></div>
            </PendingLink>
          </div>
        </DashboardPanel>

        <DashboardPanel className="dashboard-health-panel">
          <div className="dashboard-health">
            <span><Boxes size={23} /></span>
            <div>
              <small>{isArabic ? "الكتالوج" : "Catalog"}</small>
              <strong>{catalog.brands}</strong>
              <p>{isArabic ? "علامات تجارية متصلة بقاعدة البيانات" : "database-backed brands"}</p>
            </div>
          </div>
        </DashboardPanel>
      </div>

      <DashboardPanel
        id="products"
        title={isArabic ? "كتالوج المنتجات" : "Product catalog"}
        description={isArabic ? "راجع حالة النشر والأحجام وعدّل أي منتج مباشرة." : "Review publishing state and variants, then edit any product directly."}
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
            ) : (
              products.map((p) => (
                <tr key={String(p.slug)}>
                  <td>
                    <PendingLink className="dashboard-product-cell" href={`/${locale}/admin/products/${String(p.slug)}`}>
                      <span className="dashboard-product-thumb">
                        {p.variants?.[0]?.bottleImageUrl
                          ? (
                            // R2 paths are already immutable Worker assets; bypassing Next's
                            // optimizer avoids another fetch hop inside the Cloudflare runtime.
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={String(p.variants[0].bottleImageUrl)} alt="" />
                          )
                          : <Boxes size={20} />}
                      </span>
                      <span>
                        <strong>{p.name?.[locale] ?? String(p.slug)}</strong>
                        <small dir="ltr">{String(p.slug)}</small>
                      </span>
                    </PendingLink>
                  </td>
                  <td>{Array.isArray(p.variants) ? p.variants.map((v: { sizeMl: number }) => `${v.sizeMl}${isArabic ? "مل" : "ml"}`).join(" · ") : "—"}</td>
                  <td>
                    <StatusBadge tone={p.archivedAt ? "muted" : p.active ? "success" : "warning"}>
                      {p.archivedAt ? (isArabic ? "مؤرشف" : "Archived") : p.active ? (isArabic ? "منشور" : "Published") : (isArabic ? "مسودة" : "Draft")}
                    </StatusBadge>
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
      </DashboardPanel>
    </DashboardShell>
  );
}
