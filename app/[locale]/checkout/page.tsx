import type { Metadata } from "next";
import { CheckoutPage } from "@/app/components/checkout-page";
import { normalizeLocale } from "@/app/lib/catalog";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: { absolute: normalizeLocale(locale) === "ar" ? "إتمام الطلب | مياه تلال" : "Checkout | Telal Water" } };
}

export default async function CheckoutRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <CheckoutPage locale={normalizeLocale(locale)} />;
}
