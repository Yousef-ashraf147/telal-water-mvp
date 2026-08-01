import type { Metadata } from "next";
import type { Locale, Product } from "@/app/lib/catalog";
import { TELAL_CONTACT } from "@/app/lib/contact";

export const SITE_ORIGIN = "https://telalwater.com";

export const TELAL_COMPANY = {
  name: { ar: "شركة مياه تلال", en: "Telal Water Company" },
  brandName: { ar: "مياه تلال", en: "Telal Water" },
  factory: {
    ar: "المدينة الصناعية، الخرج، المملكة العربية السعودية",
    en: "Al-Kharj Industrial City, Saudi Arabia",
  },
  administration: {
    ar: "طريق صلاح الدين الأيوبي، حي الملز، الرياض، المملكة العربية السعودية",
    en: "Salah Al-Din Al-Ayyubi Road, Al-Malaz, Riyadh, Saudi Arabia",
  },
  socialProfiles: ["https://x.com/Telal_water"],
} as const;

export const PRIVATE_ROBOTS: NonNullable<Metadata["robots"]> = {
  index: false,
  follow: false,
  nocache: true,
  googleBot: {
    index: false,
    follow: false,
    noimageindex: true,
  },
};

function normalizedPath(path = ""): string {
  if (!path || path === "/") return "";
  return path.startsWith("/") ? path : `/${path}`;
}

export function localeUrl(locale: Locale, path = ""): string {
  return `${SITE_ORIGIN}/${locale}${normalizedPath(path)}`;
}

export function localizedAlternates(locale: Locale, path = ""): NonNullable<Metadata["alternates"]> {
  const suffix = normalizedPath(path);
  return {
    canonical: localeUrl(locale, suffix),
    languages: {
      "ar-SA": localeUrl("ar", suffix),
      "en-SA": localeUrl("en", suffix),
      "x-default": localeUrl("ar", suffix),
    },
  };
}

/** Escape a closing tag opener so JSON-LD can never terminate its own script element. */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function organizationJsonLd(locale: Locale) {
  const isArabic = locale === "ar";
  const organizationId = `${SITE_ORIGIN}/#organization`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["Organization", "LocalBusiness"],
        "@id": organizationId,
        name: TELAL_COMPANY.name[locale],
        alternateName: [TELAL_COMPANY.brandName.ar, TELAL_COMPANY.brandName.en],
        url: SITE_ORIGIN,
        logo: `${SITE_ORIGIN}/media/brand/telal-water-logo.webp`,
        image: `${SITE_ORIGIN}/og.png`,
        telephone: TELAL_CONTACT.international,
        description: isArabic
          ? "شركة سعودية لإنتاج وتعبئة مياه الآبار الجوفية النقية والمنخفضة الصوديوم بعلامات تلال ورود وحطين."
          : "A Saudi producer of pure, low-sodium groundwater well water under the Telal, Rode and Hiteen brands.",
        address: {
          "@type": "PostalAddress",
          streetAddress: isArabic ? "طريق صلاح الدين الأيوبي، حي الملز" : "Salah Al-Din Al-Ayyubi Road, Al-Malaz",
          addressLocality: isArabic ? "الرياض" : "Riyadh",
          addressRegion: isArabic ? "منطقة الرياض" : "Riyadh Region",
          addressCountry: "SA",
        },
        location: [
          {
            "@type": "Place",
            name: isArabic ? "مصنع مياه تلال" : "Telal Water Factory",
            address: {
              "@type": "PostalAddress",
              streetAddress: isArabic ? "المدينة الصناعية" : "Industrial City",
              addressLocality: isArabic ? "الخرج" : "Al-Kharj",
              addressRegion: isArabic ? "منطقة الرياض" : "Riyadh Region",
              addressCountry: "SA",
            },
          },
          {
            "@type": "Place",
            name: isArabic ? "الإدارة العامة" : "General Administration",
            address: {
              "@type": "PostalAddress",
              streetAddress: isArabic ? "طريق صلاح الدين الأيوبي، حي الملز" : "Salah Al-Din Al-Ayyubi Road, Al-Malaz",
              addressLocality: isArabic ? "الرياض" : "Riyadh",
              addressRegion: isArabic ? "منطقة الرياض" : "Riyadh Region",
              addressCountry: "SA",
            },
          },
        ],
        areaServed: { "@type": "Country", name: isArabic ? "المملكة العربية السعودية" : "Saudi Arabia" },
        currenciesAccepted: "SAR",
        paymentAccepted: "Cash, Debit Card",
        priceRange: "SAR 10-11 per case",
        sameAs: TELAL_COMPANY.socialProfiles,
        contactPoint: {
          "@type": "ContactPoint",
          telephone: TELAL_CONTACT.international,
          contactType: "customer service",
          areaServed: "SA",
          availableLanguage: ["ar", "en"],
        },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_ORIGIN}/#website`,
        url: SITE_ORIGIN,
        name: TELAL_COMPANY.brandName[locale],
        alternateName: TELAL_COMPANY.brandName[locale === "ar" ? "en" : "ar"],
        inLanguage: locale === "ar" ? "ar-SA" : "en-SA",
        publisher: { "@id": organizationId },
      },
    ],
  };
}

export function productJsonLd(product: Product, locale: Locale) {
  const canonical = localeUrl(locale, `/products/${encodeURIComponent(product.slug)}`);
  const prices = product.variants.flatMap((variant) => Object.values(variant.prices));
  const images = [...new Set(product.variants.flatMap((variant) => [variant.image, variant.caseImage].filter(Boolean)))]
    .map((image) => image!.startsWith("http") ? image! : `${SITE_ORIGIN}${image}`);
  const sizes = product.variants.map((variant) => `${variant.sizeMl} ml`).join(", ");

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Product",
        "@id": `${canonical}#product`,
        name: product.name[locale],
        description: product.description[locale],
        url: canonical,
        image: images,
        category: locale === "ar" ? "مياه شرب معبأة منخفضة الصوديوم" : "Low-sodium bottled drinking water",
        brand: { "@type": "Brand", name: product.name[locale] },
        additionalProperty: [
          {
            "@type": "PropertyValue",
            name: locale === "ar" ? "الصوديوم" : "Sodium",
            value: locale === "ar" ? "منخفض الصوديوم" : "Low sodium",
          },
          {
            "@type": "PropertyValue",
            name: locale === "ar" ? "الأحجام المتاحة" : "Available sizes",
            value: sizes,
          },
        ],
        offers: {
          "@type": "AggregateOffer",
          url: canonical,
          priceCurrency: "SAR",
          lowPrice: Math.min(...prices),
          highPrice: Math.max(...prices),
          offerCount: product.variants.length * 4,
          availability: "https://schema.org/InStock",
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: locale === "ar" ? "الرئيسية" : "Home", item: localeUrl(locale) },
          { "@type": "ListItem", position: 2, name: locale === "ar" ? "المنتجات" : "Products", item: localeUrl(locale, "/products") },
          { "@type": "ListItem", position: 3, name: product.name[locale], item: canonical },
        ],
      },
    ],
  };
}
