"use client";

import { ArrowLeft, ArrowRight, PackageCheck } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { CategorySelector } from "@/app/components/catalog";
import { AddToCartControl } from "@/app/components/add-to-cart-control";
import { useCart } from "@/app/components/cart-provider";
import { formatSar, Locale, LOW_SODIUM_DETAIL, LOW_SODIUM_NOTE, Product } from "@/app/lib/catalog";

export function ProductDetail({ locale, product }: { locale: Locale; product: Product }) {
  const cart = useCart();
  const [index, setIndex] = useState(Math.min(1, Math.max(0, product.variants.length - 1)));
  const isArabic = locale === "ar";
  const variant = product.variants[index];
  const Arrow = isArabic ? ArrowLeft : ArrowRight;

  if (!variant) return null;

  return (
    <section className="product-detail-page page-section" style={{ "--brand-accent": product.accent, "--brand-soft": product.softAccent } as React.CSSProperties}>
      <Link href={`/${locale}/products`} className="text-link"><Arrow size={17} />{isArabic ? "العودة للمنتجات" : "Back to products"}</Link>
      <div className="product-detail-grid">
        <div className="detail-visual"><span className="product-orbit" /><Image src={variant.caseImage ?? variant.image} alt={`${product.name[locale]} ${variant.sizeMl}`} width={1200} height={720} />{variant.illustrativeImage && <span className="illustrative-badge">{isArabic ? "صورة توضيحية" : "Illustrative image"}</span>}</div>
        <div className="detail-copy">
          <p className="eyebrow">{product.tagline[locale]}</p>
          <h1>{product.name[locale]}</h1>
          <p>{product.description[locale]}</p>
          <div className="detail-quality-note">
            <PackageCheck size={18} />
            <span>
              <strong>{LOW_SODIUM_NOTE[locale]}</strong>
              <small>{LOW_SODIUM_DETAIL[locale]}</small>
            </span>
          </div>
          <div className="detail-sizes">
            {product.variants.map((item, itemIndex) => (
              <button key={item.sku} type="button" className={itemIndex === index ? "active" : ""} onClick={() => setIndex(itemIndex)}>
                <strong>{item.sizeMl}</strong>
                <small>{isArabic ? "مل" : "ml"}</small>
              </button>
            ))}
          </div>
          <div className="detail-case-info">
            <PackageCheck />
            <span>
              <strong>{variant.bottlesPerCase} {isArabic ? "قارورة في الكرتون" : "bottles per case"}</strong>
              <small>{variant.bottlesPerCase} × {variant.sizeMl} {isArabic ? "مل" : "ml"}</small>
            </span>
          </div>
          <div className="detail-price">
            <span>{isArabic ? "سعر الكرتون" : "Price per case"}</span>
            <strong>{cart.category ? formatSar(variant.prices[cart.category], locale) : (isArabic ? "اختر فئة الطلب" : "Choose category")}</strong>
            <small>{isArabic ? "شامل الضريبة · توصيل مجاني" : "VAT included · Free delivery"}</small>
          </div>
          <AddToCartControl
            key={variant.sku}
            locale={locale}
            onAdd={(quantity) => cart.addItem(variant.sku, quantity)}
            disabled={!cart.category}
            buttonClassName="primary-button"
            className="product-detail-add-control"
          />
        </div>
      </div>
      <CategorySelector locale={locale} />
    </section>
  );
}
