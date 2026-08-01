export type Locale = "ar" | "en";
export type CustomerCategory = "home" | "mosque" | "restaurant" | "hotel";

export type LocalizedText = {
  ar: string;
  en: string;
};

export type ProductVariant = {
  sku: string;
  sizeMl: number;
  bottlesPerCase: number;
  image: string;
  caseImage?: string;
  illustrativeImage?: boolean;
  prices: Record<CustomerCategory, number>;
};

export type Product = {
  // Products created by an administrator have dynamic slugs, so this cannot be a seed-only
  // string union.
  slug: string;
  name: LocalizedText;
  tagline: LocalizedText;
  description: LocalizedText;
  accent: string;
  softAccent: string;
  variants: ProductVariant[];
};

export const BRAND_SLOGAN: LocalizedText = {
  ar: "نقاء ماله مثيل",
  en: "Purity like no other.",
};

export const LOW_SODIUM_NOTE: LocalizedText = {
  ar: "مياه منخفضة الصوديوم",
  en: "Low-sodium water",
};

export const LOW_SODIUM_DETAIL: LocalizedText = {
  ar: "اختيار لطيف للاستخدام اليومي لأن تركيبتها منخفضة الصوديوم.",
  en: "A smooth everyday choice with a low-sodium composition.",
};

export const MINIMUM_CASES = 10;
export const MAX_CASES_PER_ITEM = 999;
export const DELIVERY_FEE = 0;
export const DEFAULT_CUSTOMER_CATEGORY: CustomerCategory = "home";
/** Official Saudi Riyal sign (Unicode U+20C1) used for every customer-facing amount. */
export const SAR_SYMBOL = "\u20C1";

const prices: Record<CustomerCategory, number> = {
  home: 11,
  mosque: 10,
  restaurant: 10,
  hotel: 10,
};

export const CUSTOMER_CATEGORIES: Array<{
  id: CustomerCategory;
  name: LocalizedText;
  description: LocalizedText;
}> = [
  {
    id: "home",
    name: { ar: "منازل", en: "Homes" },
    description: { ar: `١١ ${SAR_SYMBOL} للكرتون`, en: `${SAR_SYMBOL} 11 per case` },
  },
  {
    id: "mosque",
    name: { ar: "مساجد", en: "Mosques" },
    description: { ar: `١٠ ${SAR_SYMBOL} للكرتون`, en: `${SAR_SYMBOL} 10 per case` },
  },
  {
    id: "restaurant",
    name: { ar: "مطاعم", en: "Restaurants" },
    description: { ar: `١٠ ${SAR_SYMBOL} للكرتون`, en: `${SAR_SYMBOL} 10 per case` },
  },
  {
    id: "hotel",
    name: { ar: "فنادق", en: "Hotels" },
    description: { ar: `١٠ ${SAR_SYMBOL} للكرتون`, en: `${SAR_SYMBOL} 10 per case` },
  },
];

export const PRODUCTS: Product[] = [
  {
    slug: "telal",
    name: { ar: "مياه تلال", en: "Telal Water" },
    tagline: { ar: "علامتنا الرائدة", en: "Our flagship water" },
    description: {
      ar: "مياه آبار جوفية نقية ومنخفضة الصوديوم، معبأة بعناية لترافق يومك بجودة موثوقة وانتعاش صافٍ.",
      en: "Pure, low-sodium groundwater well water, carefully bottled for dependable quality and clean refreshment every day.",
    },
    accent: "#0479a8",
    softAccent: "#dff5fb",
    variants: [
      {
        sku: "TELAL-200-CASE",
        sizeMl: 200,
        bottlesPerCase: 48,
        image: "/media/products/cutouts/telal-200-cutout.webp",
        caseImage: "/media/products/cutouts/telal-case-200-cutout.webp",
        prices,
      },
      {
        sku: "TELAL-330-CASE",
        sizeMl: 330,
        bottlesPerCase: 40,
        image: "/media/products/cutouts/telal-330-cutout.webp",
        caseImage: "/media/products/cutouts/telal-case-330-cutout.webp",
        prices,
      },
      {
        sku: "TELAL-600-CASE",
        sizeMl: 600,
        bottlesPerCase: 30,
        image: "/media/products/cutouts/telal-600-cutout.webp",
        caseImage: "/media/products/cutouts/telal-case-600-cutout.webp",
        prices,
      },
    ],
  },
  {
    slug: "rode",
    name: { ar: "مياه رود", en: "Rode Water" },
    tagline: { ar: "نقاء يليق بيومك", en: "Purity for every day" },
    description: {
      ar: "توازن رشيق بين النقاء والانتعاش مع تركيبة منخفضة الصوديوم، بخيارات عملية تناسب العائلة والضيافة والعمل.",
      en: "A refreshing low-sodium balance of purity and convenience, with practical options for family, hospitality and work.",
    },
    accent: "#6f3d8f",
    softAccent: "#f2eafb",
    variants: [
      {
        sku: "RODE-200-CASE",
        sizeMl: 200,
        bottlesPerCase: 48,
        image: "/media/products/cutouts/rode-200-cutout.webp",
        prices,
      },
      {
        sku: "RODE-330-CASE",
        sizeMl: 330,
        bottlesPerCase: 40,
        image: "/media/products/cutouts/rode-330-cutout.webp",
        prices,
      },
      {
        sku: "RODE-600-CASE",
        sizeMl: 600,
        bottlesPerCase: 30,
        image: "/media/products/cutouts/rode-600-cutout.webp",
        prices,
      },
    ],
  },
  {
    slug: "hiteen",
    name: { ar: "مياه حطين", en: "Hiteen Water" },
    tagline: { ar: "قوة طبيعية متوازنة", en: "Naturally balanced" },
    description: {
      ar: "خيار منخفض الصوديوم وموثوق للمنشآت والمجتمعات التي تبحث عن جودة ثابتة وتعبئة عملية.",
      en: "A dependable low-sodium choice for organizations and communities looking for consistent quality and practical packaging.",
    },
    accent: "#0b628c",
    softAccent: "#e0f1f7",
    variants: [
      {
        sku: "HITEEN-200-CASE",
        sizeMl: 200,
        bottlesPerCase: 48,
        image: "/media/products/cutouts/hiteen-330-cutout.webp",
        illustrativeImage: true,
        prices,
      },
      {
        sku: "HITEEN-330-CASE",
        sizeMl: 330,
        bottlesPerCase: 40,
        image: "/media/products/cutouts/hiteen-330-cutout.webp",
        caseImage: "/media/products/cutouts/hiteen-case-330-cutout.webp",
        prices,
      },
      {
        sku: "HITEEN-600-CASE",
        sizeMl: 600,
        bottlesPerCase: 30,
        image: "/media/products/cutouts/hiteen-330-cutout.webp",
        illustrativeImage: true,
        prices,
      },
    ],
  },
];

export function normalizeLocale(value: string): Locale {
  return value === "en" ? "en" : "ar";
}

export function findVariant(sku: string) {
  return findVariantInProducts(PRODUCTS, sku);
}

/** Pure catalog lookup shared by the cart, drawer, checkout and tests. */
export function findVariantInProducts(products: Product[], sku: string) {
  for (const product of products) {
    const variant = product.variants.find((item) => item.sku === sku);
    if (variant) return { product, variant };
  }
  return null;
}

export function formatSar(value: number, locale: Locale) {
  const amount = new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-SA", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);

  // Preserve each locale's familiar currency placement while forcing the new symbol even on
  // browsers and Worker runtimes whose Intl data still renders the legacy SAR abbreviation.
  return locale === "ar"
    ? `${amount}\u00A0${SAR_SYMBOL}`
    : `${SAR_SYMBOL}\u00A0${amount}`;
}
