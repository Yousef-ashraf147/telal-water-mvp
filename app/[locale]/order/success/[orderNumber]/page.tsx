import type { Metadata } from "next";
import { OrderSuccess } from "@/app/components/order-success";
import { normalizeLocale } from "@/app/lib/catalog";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: { absolute: normalizeLocale(locale) === "ar" ? "تم استلام الطلب | مياه تلال" : "Order received | Telal Water" } };
}

export default async function SuccessRoute({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; orderNumber: string }>;
  searchParams: Promise<{ demo?: string }>;
}) {
  const [{ locale, orderNumber }, search] = await Promise.all([params, searchParams]);
  return <OrderSuccess locale={normalizeLocale(locale)} orderNumber={orderNumber} demo={search.demo === "1"} />;
}
