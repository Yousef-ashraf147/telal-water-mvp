import type { Metadata } from "next";
import { headers } from "next/headers";
import { BRAND_SLOGAN, LOW_SODIUM_NOTE } from "@/app/lib/catalog";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const metadataBase = new URL(`${protocol}://${host}`);

  return {
    metadataBase,
    title: {
      default: "مياه تلال | Telal Water",
      template: "%s | مياه تلال",
    },
    description:
      "مياه تلال ورود وحطين - مياه آبار جوفية نقية ومنخفضة الصوديوم، تعبئة موثوقة وتوصيل مجاني للطلبات من 10 كراتين.",
    icons: { icon: "/media/brand/telal-water-logo.png", shortcut: "/media/brand/telal-water-logo.png" },
    openGraph: {
      type: "website",
      title: `مياه تلال | ${BRAND_SLOGAN.ar}`,
      description: `ثلاث علامات سعودية للمياه النقية والمنخفضة الصوديوم، وتوصيل مجاني للطلبات من 10 كراتين. ${LOW_SODIUM_NOTE.en}.`,
      images: [{ url: "/og.png", width: 1792, height: 909, alt: `مياه تلال - ${BRAND_SLOGAN.ar}` }],
    },
    twitter: { card: "summary_large_image", images: ["/og.png"] },
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
