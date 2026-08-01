import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { BRAND_SLOGAN, LOW_SODIUM_NOTE } from "@/app/lib/catalog";
import { SITE_ORIGIN } from "@/app/lib/seo";
import "./globals.css";

// Keep the responsive viewport explicit while preserving the user's ability to pinch-to-zoom.
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(SITE_ORIGIN),
    title: {
      default: "مياه تلال | مياه شرب منخفضة الصوديوم في السعودية",
      template: "%s | مياه تلال",
    },
    description:
      "مياه تلال ورود وحطين - مياه آبار جوفية نقية ومنخفضة الصوديوم، تعبئة موثوقة وتوصيل مجاني للطلبات من 10 كراتين.",
    icons: { icon: "/favicon.png", shortcut: "/favicon.png" },
    openGraph: {
      type: "website",
      url: SITE_ORIGIN,
      siteName: "Telal Water | مياه تلال",
      locale: "ar_SA",
      alternateLocale: ["en_SA"],
      title: `مياه تلال | ${BRAND_SLOGAN.ar}`,
      description: `ثلاث علامات سعودية للمياه النقية والمنخفضة الصوديوم، وتوصيل مجاني للطلبات من 10 كراتين. ${LOW_SODIUM_NOTE.en}.`,
      images: [{ url: "/og.png", width: 1792, height: 909, alt: `مياه تلال - ${BRAND_SLOGAN.ar}` }],
    },
    twitter: {
      card: "summary_large_image",
      title: `مياه تلال | ${BRAND_SLOGAN.ar}`,
      description: `مياه آبار جوفية نقية ومنخفضة الصوديوم. ${LOW_SODIUM_NOTE.en}.`,
      images: ["/og.png"],
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const requestHeaders = await headers();
  const locale = requestHeaders.get("x-telal-locale") === "en" ? "en" : "ar";
  return (
    <html lang={locale === "ar" ? "ar-SA" : "en-SA"} dir={locale === "ar" ? "rtl" : "ltr"}>
      <head>
        <link rel="preload" href="/fonts/plex-arabic-arabic-400.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/plex-arabic-arabic-700.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
