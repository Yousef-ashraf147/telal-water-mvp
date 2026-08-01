import type { Metadata } from "next";
import { HomePage } from "@/app/components/home-page";
import { normalizeLocale } from "@/app/lib/catalog";
import {
  localizedAlternates,
  localeUrl,
  organizationJsonLd,
  serializeJsonLd,
} from "@/app/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: localeParam } = await params;
  const locale = normalizeLocale(localeParam);
  const isArabic = locale === "ar";
  const title = isArabic
    ? "مياه تلال | مياه شرب منخفضة الصوديوم في السعودية"
    : "Telal Water | Low-Sodium Drinking Water in Saudi Arabia";
  const description = isArabic
    ? "مياه تلال ورود وحطين: مياه آبار جوفية نقية ومنخفضة الصوديوم بأحجام 200 و330 و600 مل، مع توصيل مجاني للطلبات من 10 كراتين."
    : "Telal, Rode and Hiteen pure low-sodium groundwater water in 200ml, 330ml and 600ml sizes, with free delivery from 10 cases.";
  return {
    title: { absolute: title },
    description,
    alternates: localizedAlternates(locale),
    openGraph: {
      title,
      description,
      url: localeUrl(locale),
      locale: isArabic ? "ar_SA" : "en_SA",
      alternateLocale: [isArabic ? "en_SA" : "ar_SA"],
    },
  };
}

export default async function LocaleHome({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: localeParam } = await params;
  const locale = normalizeLocale(localeParam);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(organizationJsonLd(locale)) }} />
      <HomePage locale={locale} />
    </>
  );
}
