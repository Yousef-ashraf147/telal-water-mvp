import { notFound } from "next/navigation";
import { CartProvider } from "@/app/components/cart-provider";
import { SiteShell } from "@/app/components/site-shell";
import { normalizeLocale } from "@/app/lib/catalog";
import { getPublicProducts } from "@/app/lib/catalog-repo";

export function generateStaticParams() {
  return [{ locale: "ar" }, { locale: "en" }];
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: localeParam } = await params;
  if (!['ar', 'en'].includes(localeParam)) notFound();
  const locale = normalizeLocale(localeParam);
  const products = await getPublicProducts();

  return (
    <CartProvider products={products}>
      <SiteShell locale={locale}>{children}</SiteShell>
    </CartProvider>
  );
}
