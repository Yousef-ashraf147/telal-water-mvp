import type { Metadata } from "next";
import { CartPage } from "@/app/components/cart-page";
import { normalizeLocale } from "@/app/lib/catalog";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: { absolute: normalizeLocale(locale) === "ar" ? "سلة الطلب | مياه تلال" : "Your cart | Telal Water" } };
}

export default async function CartRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <CartPage locale={normalizeLocale(locale)} />;
}
