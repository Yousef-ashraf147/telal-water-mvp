"use client";

import { motion } from "motion/react";
import { Check, Hotel, House, MoonStar, PackageCheck, Sparkles, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { useCart } from "@/app/components/cart-provider";
import { AddToCartControl } from "@/app/components/add-to-cart-control";
import {
  CUSTOMER_CATEGORIES,
  CustomerCategory,
  formatSar,
  Locale,
  Product,
} from "@/app/lib/catalog";

// One clear, scalable symbol for each pricing category.
const CATEGORY_ICONS = {
  home: House,
  mosque: MoonStar,
  restaurant: UtensilsCrossed,
  hotel: Hotel,
} satisfies Record<CustomerCategory, typeof House>;

export function CategorySelector({ locale }: { locale: Locale }) {
  const cart = useCart();
  const isArabic = locale === "ar";
  const [conflict, setConflict] = useState<CustomerCategory | null>(null);

  const choose = (category: CustomerCategory) => {
    const result = cart.setCategory(category);
    if (result === "conflict") setConflict(category);
  };

  return (
    <div className="category-selector">
      <div className="category-heading">
        <div>
          <p className="eyebrow">{isArabic ? "سعر يناسبك" : "Pricing made for you"}</p>
          <h3>{isArabic ? "اختر فئة طلبك" : "Choose your order category"}</h3>
        </div>
        <p>{isArabic ? "تم اختيار المنازل افتراضيًا. يمكنك تغيير الفئة قبل إضافة أول منتج، ولا يمكن دمج فئتين في سلة واحدة." : "Homes is selected by default. You can change it before adding the first item; different categories cannot share one cart."}</p>
      </div>
      <div className="category-grid" role="radiogroup" aria-label={isArabic ? "فئة العميل" : "Customer category"}>
        {CUSTOMER_CATEGORIES.map((category) => {
          const CategoryIcon = CATEGORY_ICONS[category.id];
          const active = cart.category === category.id;
          return (
            <button
              key={category.id}
              type="button"
              role="radio"
              aria-checked={active}
              className={active ? "active" : ""}
              onClick={() => choose(category.id)}
            >
              <span className={`category-icon ${category.id === "mosque" ? "mosque-category-icon" : ""}`}>
                {category.id === "mosque" ? (
                  <Image src="/media/categories/masjid-logo.jpg" alt="" width={46} height={46} unoptimized />
                ) : (
                  <CategoryIcon size={22} strokeWidth={1.8} />
                )}
                {active && <span className="category-check"><Check size={12} strokeWidth={3} /></span>}
              </span>
              <strong>{category.name[locale]}</strong>
              <small>{category.description[locale]}</small>
            </button>
          );
        })}
      </div>

      {conflict && (
        <div className="category-conflict" role="alert">
          <p>{isArabic ? "لا يمكن الجمع بين فئات أسعار مختلفة في طلب واحد. هل تريد إفراغ السلة وتغيير الفئة؟" : "Different pricing categories cannot be combined. Clear the cart and switch category?"}</p>
          <div>
            <button type="button" className="secondary-button" onClick={() => setConflict(null)}>{isArabic ? "الاحتفاظ بالسلة" : "Keep cart"}</button>
            <button type="button" className="danger-button" onClick={() => { cart.clearAndSetCategory(conflict); setConflict(null); }}>{isArabic ? "إفراغ وتغيير الفئة" : "Clear and switch"}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ProductCatalog({
  locale,
  compact = false,
  products,
}: {
  locale: Locale;
  compact?: boolean;
  /** Live catalogue from MongoDB. Defaults to the seed array so a caller that has not been
      migrated still renders, rather than showing an empty shop. */
  products?: Product[];
}) {
  const cart = useCart();
  // The layout owns the shared live catalogue. Reusing that exact array prevents product cards
  // and the cart provider from drifting apart when MongoDB has a transient read failure.
  const catalogProducts = products ?? cart.products;
  const isArabic = locale === "ar";
  return (
    <section className={`catalog-section ${compact ? "compact-catalog" : ""}`} id="products">
      {/* On /products the page hero already carries this heading and the order terms. */}
      {!compact && (
        <div className="section-heading">
          <div>
            <p className="eyebrow"><Sparkles size={15} /> {isArabic ? "ثلاث علامات. نقاء واحد." : "Three brands. One standard of purity."}</p>
            <h2>{isArabic ? "اختر الماء الذي يناسب يومك" : "Choose the water that fits your day"}</h2>
          </div>
          <p>{isArabic ? "كل الأحجام متوفرة بالكرتون، والتوصيل مجاني. الحد الأدنى للطلب ١٠ كراتين." : "Every size is sold by the case with free delivery. Minimum order is 10 cases."}</p>
        </div>
      )}
      <CategorySelector locale={locale} />
      <div className="product-grid">
        {catalogProducts.map((product, index) => (
          <ProductCard key={product.slug} product={product} locale={locale} index={index} />
        ))}
      </div>
    </section>
  );
}

function ProductCard({ product, locale, index }: { product: Product; locale: Locale; index: number }) {
  const cart = useCart();
  const isArabic = locale === "ar";
  // Prefer the middle size (330 ml on the seeded three-variant products) but never assume a
  // product has more than one. An admin-created product with a single variant used to crash
  // here, because the index was hardcoded to 1 and the catalogue was a fixed array.
  const [selectedIndex, setSelectedIndex] = useState(() => Math.min(1, product.variants.length - 1));
  const [needsCategory, setNeedsCategory] = useState(false);
  // Clamped on read too: the variant list can shrink under an open page when an admin saves.
  const variant = product.variants[Math.min(selectedIndex, product.variants.length - 1)];
  const price = cart.category && variant ? variant.prices[cart.category] : null;

  // A product with no usable variant cannot be priced or added, so render nothing rather than
  // a broken card. getPublicProducts already filters these out; this is the last line of defence.
  if (!variant) return null;

  const add = (quantity: number) => {
    if (!cart.category) {
      setNeedsCategory(true);
      document.querySelector(".category-selector")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    setNeedsCategory(false);
    return cart.addItem(variant.sku, quantity);
  };

  return (
    <motion.article
      className="product-card"
      style={{ "--brand-accent": product.accent, "--brand-soft": product.softAccent } as React.CSSProperties}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ delay: index * 0.08, duration: 0.55 }}
    >
      <div className="product-visual">
        <span className="product-orbit" />
        {/* The wrapper owns hover zoom so size-change animation can remain independent. */}
        <div className="product-image-zoom">
          <motion.img
            key={variant.image + variant.sizeMl}
            src={variant.image}
            alt={`${product.name[locale]} ${variant.sizeMl} ${isArabic ? "مل" : "ml"}`}
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          />
        </div>
        <span className="size-stamp">{variant.sizeMl}<small>{isArabic ? "مل" : "ml"}</small></span>
        {variant.illustrativeImage && <span className="illustrative-badge">{isArabic ? "صورة توضيحية" : "Illustrative image"}</span>}
      </div>
      <div className="product-copy">
        <p className="product-tagline">{product.tagline[locale]}</p>
        <h3>{product.name[locale]}</h3>
        <p>{product.description[locale]}</p>
        <div className="size-options" role="group" aria-label={isArabic ? "اختر الحجم" : "Choose size"}>
          {product.variants.map((item, itemIndex) => (
            <button
              type="button"
              key={item.sku}
              className={selectedIndex === itemIndex ? "active" : ""}
              onClick={() => setSelectedIndex(itemIndex)}
            >
              {item.sizeMl} {isArabic ? "مل" : "ml"}
            </button>
          ))}
        </div>
        <div className="case-line">
          <PackageCheck size={18} />
          <span>{variant.bottlesPerCase} {isArabic ? `قارورة × ${variant.sizeMl} مل` : `bottles × ${variant.sizeMl} ml`}</span>
        </div>
        <div className="product-purchase">
          <div>
            <small>{isArabic ? "سعر الكرتون" : "Per case"}</small>
            <strong>{price !== null ? formatSar(price, locale) : (isArabic ? "اختر الفئة" : "Choose category")}</strong>
            {price !== null && <span>{isArabic ? "شامل الضريبة" : "VAT included"}</span>}
          </div>
          <AddToCartControl key={variant.sku} locale={locale} onAdd={add} />
        </div>
        {needsCategory && <p className="inline-error">{isArabic ? "اختر فئة طلبك أولاً" : "Choose your order category first"}</p>}
        <Link href={`/${locale}/products/${product.slug}`} className="product-detail-link">
          {isArabic ? "تفاصيل المنتج" : "Product details"}
        </Link>
      </div>
    </motion.article>
  );
}
