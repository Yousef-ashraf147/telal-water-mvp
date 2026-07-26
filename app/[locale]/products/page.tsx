import type { Metadata } from "next";
import { ProductCatalog } from "@/app/components/catalog";
import { normalizeLocale } from "@/app/lib/catalog";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: localeParam } = await params;
  const locale = normalizeLocale(localeParam);
  return {
    title: { absolute: locale === "ar" ? "منتجاتنا | مياه تلال" : "Products | Telal Water" },
    description: locale === "ar"
      ? "تعرّف على مياه تلال ورود وحطين بأحجام 200 و330 و600 مل."
      : "Explore Telal, Rode, and Hiteen water in 200ml, 330ml, and 600ml sizes.",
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
