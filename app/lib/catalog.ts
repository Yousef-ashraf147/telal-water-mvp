export type Locale = "ar" | "en";
export type CustomerCategory = "home" | "mosque" | "restaurant" | "hotel";

export type LocalizedText = {
  ar: string;
  en: string;
};

export type ProductVariant = {
  sku: string;
  sizeMl: 200 | 330 | 600;
  bottlesPerCase: 48 | 40 | 30;
  image: string;
  caseImage?: string;
  illustrativeImage?: boolean;
  prices: Record<CustomerCategory, number>;
};

export type Product = {
  slug: "telal" | "rode" | "hiteen";
  name: LocalizedText;
  tagline: LocalizedText;
  description: LocalizedText;
  accent: string;
  softAccent: string;
  variants: ProductVariant[];
};

export const MINIMUM_CASES = 10;
export const DELIVERY_FEE = 0;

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
    description: { ar: "١١ ر.س للكرتون", en: "SAR 11 per case" },
  },
  {
    id: "mosque",
    name: { ar: "مساجد", en: "Mosques" },
    description: { ar: "١٠ ر.س للكرتون", en: "SAR 10 per case" },
  },
  {
    id: "restaurant",
    name: { ar: "مطاعم", en: "Restaurants" },
    description: { ar: "١٠ ر.س للكرتون", en: "SAR 10 per case" },
  },
  {
    id: "hotel",
    name: { ar: "فنادق", en: "Hotels" },
    description: { ar: "١٠ ر.س للكرتون", en: "SAR 10 per case" },
  },
];

export const PRODUCTS: Product[] = [
  {
    slug: "telal",
    name: { ar: "مياه تلال", en: "Telal Water" },
    tagline: { ar: "علامتنا الرائدة", en: "Our flagship water" },
    description: {
      ar: "مياه آبار جوفية نقية، معبأة بعناية لترافق يومك بجودة موثوقة وانتعاش صافٍ.",
      en: "Pure groundwater well water, carefully bottled for dependable quality and clean refreshment every day.",
    },
    accent: "#0479a8",
    softAccent: "#dff5fb",
    variants: [
      {
        sku: "TELAL-200-CASE",
        sizeMl: 200,
        bottlesPerCase: 48,
        image: "/media/products/cutouts/telal-200-cutout.png",
        caseImage: "/media/products/cutouts/telal-case-200-cutout.png",
        prices,
      },
      {
        sku: "TELAL-330-CASE",
        sizeMl: 330,
        bottlesPerCase: 40,
        image: "/media/products/cutouts/telal-330-cutout.png",
        caseImage: "/media/products/cutouts/telal-case-330-cutout.png",
        prices,
      },
      {
        sku: "TELAL-600-CASE",
        sizeMl: 600,
        bottlesPerCase: 30,
        image: "/media/products/cutouts/telal-600-cutout.png",
        caseImage: "/media/products/cutouts/telal-case-600-cutout.png",
        prices,
      },
    ],
  },
  {
    slug: "rode",
    name: { ar: "مياه رود", en: "Rode Water" },
    tagline: { ar: "نقاء يليق بيومك", en: "Purity for every day" },
    description: {
      ar: "توازن رشيق بين النقاء والانتعاش، بخيارات عملية تناسب العائلة والضيافة والعمل.",
      en: "A refreshing balance of purity and convenience, with practical options for family, hospitality and work.",
    },
    accent: "#6f3d8f",
    softAccent: "#f2eafb",
    variants: [
      {
        sku: "RODE-200-CASE",
        sizeMl: 200,
        bottlesPerCase: 48,
        image: "/media/products/cutouts/rode-200-cutout.png",
        prices,
      },
      {
        sku: "RODE-330-CASE",
        sizeMl: 330,
        bottlesPerCase: 40,
        image: "/media/products/cutouts/rode-330-cutout.png",
        prices,
      },
      {
        sku: "RODE-600-CASE",
        sizeMl: 600,
        bottlesPerCase: 30,
        image: "/media/products/cutouts/rode-600-cutout.png",
        prices,
      },
    ],
  },
  {
    slug: "hiteen",
    name: { ar: "مياه حطين", en: "Hiteen Water" },
    tagline: { ar: "قوة طبيعية متوازنة", en: "Naturally balanced" },
    description: {
      ar: "خيار موثوق للمنشآت والمجتمعات التي تبحث عن جودة ثابتة وتعبئة عملية.",
      en: "A dependable choice for organizations and communities looking for consistent quality and practical packaging.",
    },
    accent: "#0b628c",
    softAccent: "#e0f1f7",
    variants: [
      {
        sku: "HITEEN-200-CASE",
        sizeMl: 200,
        bottlesPerCase: 48,
        image: "/media/products/cutouts/hiteen-330-cutout.png",
        illustrativeImage: true,
        prices,
      },
      {
        sku: "HITEEN-330-CASE",
        sizeMl: 330,
        bottlesPerCase: 40,
        image: "/media/products/cutouts/hiteen-330-cutout.png",
        caseImage: "/media/products/cutouts/hiteen-case-330-cutout.png",
        prices,
      },
      {
        sku: "HITEEN-600-CASE",
        sizeMl: 600,
        bottlesPerCase: 30,
        image: "/media/products/cutouts/hiteen-330-cutout.png",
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
  for (const product of PRODUCTS) {
    const variant = product.variants.find((item) => item.sku === sku);
    if (variant) return { product, variant };
  }
  return null;
}

export function formatSar(value: number, locale: Locale) {
  return new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-SA", {
    style: "currency",
    currency: "SAR",
    maximumFractionDigits: 0,
  }).format(value);
}
