import type { Metadata } from "next";
import { ProductCatalog } from "@/app/components/catalog";
import { normalizeLocale } from "@/app/lib/catalog";
import { localizedAlternates, localeUrl } from "@/app/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: localeParam } = await params;
  const locale = normalizeLocale(localeParam);
  const isArabic = locale === "ar";
  const title = isArabic ? "منتجات مياه تلال ورود وحطين | منخفضة الصوديوم" : "Telal, Rode and Hiteen Low-Sodium Water Products";
  const description = isArabic
    ? "اكتشف مياه تلال ورود وحطين المنخفضة الصوديوم بأحجام 200 و330 و600 مل وأسعار شاملة الضريبة وتوصيل مجاني."
    : "Explore low-sodium Telal, Rode and Hiteen water in 200ml, 330ml and 600ml sizes, with tax-inclusive prices and free delivery.";
  return {
    title: { absolute: title },
    description,
    alternates: localizedAlternates(locale, "/products"),
    openGraph: { title, description, url: localeUrl(locale, "/products"), locale: isArabic ? "ar_SA" : "en_SA" },
  };
}

export default async function ProductsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: localeParam } = await params;
  const locale = normalizeLocale(localeParam);
  const isArabic = locale === "ar";
  return (
    <>
      <section className="inner-hero">
        <p className="eyebrow">{isArabic ? "تلال · رود · حطين" : "Telal · Rode · Hiteen"}</p>
        <h1>{isArabic ? "الماء المناسب لكل لحظة" : "The right water for every moment"}</h1>
        <p>{isArabic ? "كل الأحجام تُباع بالكرتون مع توصيل مجاني، والحد الأدنى للطلب ١٠ كراتين." : "Every size is sold by the case with free delivery. Minimum order is 10 cases."}</p>
      </section>
      <ProductCatalog locale={locale} compact />
    </>
  );
}
