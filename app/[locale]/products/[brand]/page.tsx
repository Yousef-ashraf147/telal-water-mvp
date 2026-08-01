import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetail } from "@/app/components/product-detail";
import { normalizeLocale, PRODUCTS } from "@/app/lib/catalog";
import { getPublicProductBySlug } from "@/app/lib/catalog-repo";
import {
  localizedAlternates,
  localeUrl,
  productJsonLd,
  serializeJsonLd,
} from "@/app/lib/seo";

export async function generateStaticParams() {
  return PRODUCTS.flatMap((product) => [
    { locale: "ar", brand: product.slug },
    { locale: "en", brand: product.slug },
  ]);
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; brand: string }> }): Promise<Metadata> {
  const { locale: localeParam, brand } = await params;
  const product = await getPublicProductBySlug(brand);
  if (!product) return {};
  const locale = normalizeLocale(localeParam);
  const isArabic = locale === "ar";
  const title = `${product.name[locale]} | ${isArabic ? "مياه منخفضة الصوديوم" : "Low-Sodium Water"}`;
  const path = `/products/${encodeURIComponent(product.slug)}`;
  return {
    title: { absolute: title },
    description: product.description[locale],
    alternates: localizedAlternates(locale, path),
    openGraph: {
      title,
      description: product.description[locale],
      url: localeUrl(locale, path),
      locale: isArabic ? "ar_SA" : "en_SA",
      images: product.variants[0]?.image ? [{ url: product.variants[0].image, alt: product.name[locale] }] : undefined,
    },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ locale: string; brand: string }> }) {
  const { locale: localeParam, brand } = await params;
  const product = await getPublicProductBySlug(brand);
  if (!product) notFound();
  const locale = normalizeLocale(localeParam);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(productJsonLd(product, locale)) }} />
      <ProductDetail locale={locale} product={product} />
    </>
  );
}
