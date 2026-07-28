import { redirect } from "next/navigation";
import { getCurrentSession, canManageProducts } from "@/app/lib/authz";
import { withDb } from "@/app/lib/mongo";
import { normalizeLocale } from "@/app/lib/catalog";
import { ProductEditor } from "@/app/components/product-editor";

export default async function NewProductPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: localeParam } = await params;
  const locale = normalizeLocale(localeParam);
  const user = await getCurrentSession();
  if (!user) redirect(`/${locale}/login`);
  if (!canManageProducts(user)) redirect(`/${locale}`);

  const brandDocs = await withDb((db) =>
    db.collection("brands").find({}, { projection: { slug: 1, name: 1 } }).sort({ sortOrder: 1 }).toArray(),
  );
  const brands = brandDocs.map((b) => ({ slug: String(b.slug), name: String(b.name?.[locale] ?? b.slug) }));

  return <ProductEditor locale={locale} mode="create" brands={brands} />;
}
