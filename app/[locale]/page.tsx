import type { Metadata } from "next";
import { HomePage } from "@/app/components/home-page";
import { BRAND_SLOGAN, normalizeLocale } from "@/app/lib/catalog";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: localeParam } = await params;
  const locale = normalizeLocale(localeParam);
  return {
    title: { absolute: locale === "ar" ? `${BRAND_SLOGAN.ar} | مياه تلال` : `${BRAND_SLOGAN.en} | Telal Water` },
  };
}

export default async function LocaleHome({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: localeParam } = await params;
  return <HomePage locale={normalizeLocale(localeParam)} />;
}
