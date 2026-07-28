import { notFound, redirect } from "next/navigation";
import { getCurrentSession, canManageProducts } from "@/app/lib/authz";
import { withDb } from "@/app/lib/mongo";
import { normalizeLocale } from "@/app/lib/catalog";
import { ProductEditor, type EditorVariant } from "@/app/components/product-editor";

export default async function EditProductPage({
  params,
}: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale: localeParam, slug } = await params;
  const locale = normalizeLocale(localeParam);
  const user = await getCurrentSession();
  if (!user) redirect(`/${locale}/login`);
  if (!canManageProducts(user)) redirect(`/${locale}`);

  const data = await withDb(async (db) => {
    const product = await db.collection("products").findOne({ slug });
    if (!product) return null;
    const [brands, categories] = await Promise.all([
      db.collection("brands").find({}, { projection: { slug: 1, name: 1 } }).sort({ sortOrder: 1 }).toArray(),
      db.collection("customer_categories").find({}).toArray(),
    ]);
    return { product, brands, categories };
  });
  if (!data) notFound();

  // Prices are stored by category _id; the editor works in stable category codes.
  const codeById = new Map(data.categories.map((c) => [String(c._id), String(c.code)]));
  const brandSlug = String(data.brands.find((b) => String(b._id) === String(data.product.brandId))?.slug ?? "");

  const variants: EditorVariant[] = (data.product.variants ?? []).map((v: Record<string, unknown>) => ({
    sku: String(v.sku ?? ""),
    sizeMl: Number(v.sizeMl ?? 0),
    bottlesPerCase: Number(v.bottlesPerCase ?? 0),
    bottleImageUrl: String(v.bottleImageUrl ?? ""),
    caseImageUrl: String(v.caseImageUrl ?? ""),
    prices: Object.fromEntries(
      ((v.prices as { customerCategoryId: unknown; amountHalalas: number }[]) ?? [])
        .map((p) => [codeById.get(String(p.customerCategoryId)) ?? "", p.amountHalalas])
        .filter(([code]) => code),
    ),
  }));

  return (
    <ProductEditor
      locale={locale}
      mode="edit"
      brands={data.brands.map((b) => ({ slug: String(b.slug), name: String(b.name?.[locale] ?? b.slug) }))}
      initial={{
        slug: String(data.product.slug),
        brandSlug,
        version: Number(data.product.version ?? 1),
        name: { ar: String(data.product.name?.ar ?? ""), en: String(data.product.name?.en ?? "") },
        tagline: { ar: String(data.product.tagline?.ar ?? ""), en: String(data.product.tagline?.en ?? "") },
        description: { ar: String(data.product.description?.ar ?? ""), en: String(data.product.description?.en ?? "") },
        active: Boolean(data.product.active),
        variants,
      }}
    />
  );
}
