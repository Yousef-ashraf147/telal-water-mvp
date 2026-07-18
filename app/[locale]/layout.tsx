import { notFound } from "next/navigation";
import { CartProvider } from "@/app/components/cart-provider";
import { SiteShell } from "@/app/components/site-shell";
import { normalizeLocale } from "@/app/lib/catalog";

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

  return (
    <CartProvider>
      <SiteShell locale={locale}>{children}</SiteShell>
    </CartProvider>
  );
}

