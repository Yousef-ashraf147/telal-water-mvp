"use client";

import { ArrowLeft, ArrowRight, Minus, PackageOpen, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useCart } from "@/app/components/cart-provider";
import { PendingLink } from "@/app/components/pending-link";
import { CUSTOMER_CATEGORIES, formatSar, Locale, MINIMUM_CASES } from "@/app/lib/catalog";

export function CartPage({ locale }: { locale: Locale }) {
  const cart = useCart();
  const isArabic = locale === "ar";
  const Arrow = isArabic ? ArrowLeft : ArrowRight;
  const categoryName = CUSTOMER_CATEGORIES.find((item) => item.id === cart.category)?.name[locale];

  if (cart.items.length === 0) {
    return (
      <section className="empty-page-state page-section">
        <span><PackageOpen size={35} /></span>
        <p className="eyebrow">{isArabic ? "سلة الطلب" : "Order cart"}</p>
        <h1>{isArabic ? "سلتك فارغة الآن" : "Your cart is empty"}</h1>
        <p>{isArabic ? "اختر فئة الطلب واستعرض مياه تلال ورود وحطين." : "Choose an order category and browse Telal, Rode and Hiteen water."}</p>
        <PendingLink className="primary-button" href={`/${locale}/products`} pendingLabel={isArabic ? "جارٍ التحميل…" : "Loading…"}>{isArabic ? "عرض المنتجات" : "Browse products"}<Arrow size={18} /></PendingLink>
      </section>
    );
  }

  return (
    <section className="cart-page page-section">
      <div className="page-title-row">
        <div><p className="eyebrow">{isArabic ? "راجع طلبك" : "Review your order"}</p><h1>{isArabic ? "سلة المياه" : "Water cart"}</h1></div>
        <div className="cart-category-pill"><span>{isArabic ? "فئة الطلب" : "Order category"}</span><strong>{categoryName}</strong></div>
      </div>
      <div className="cart-layout">
        <div className="cart-list">
          {cart.items.map((item) => {
            const entry = cart.getVariant(item.sku);
            if (!entry || !cart.category) return null;
            const lineTotal = entry.variant.prices[cart.category] * item.quantity;
            return (
              <article className="cart-line" key={item.sku}>
                <div className="cart-line-image">
                  {/* Product media may come from static assets or R2. Serving the original URL
                      avoids sending cart thumbnails through an unavailable image optimizer. */}
                  <Image
                    src={entry.variant.image}
                    alt={entry.product.name[locale]}
                    width={180}
                    height={220}
                    unoptimized
                  />
                </div>
                <div className="cart-line-copy"><p className="product-tagline">{entry.product.tagline[locale]}</p><h2>{entry.product.name[locale]}</h2><p>{entry.variant.bottlesPerCase} {isArabic ? `قارورة × ${entry.variant.sizeMl} مل` : `bottles × ${entry.variant.sizeMl} ml`}</p><small>{formatSar(entry.variant.prices[cart.category], locale)} / {isArabic ? "كرتون" : "case"}</small></div>
                <div className="cart-line-actions">
                  <div className="quantity-control"><button type="button" onClick={() => cart.updateQuantity(item.sku, item.quantity - 1)}><Minus size={16} /></button><span>{item.quantity}</span><button type="button" onClick={() => cart.updateQuantity(item.sku, item.quantity + 1)}><Plus size={16} /></button></div>
                  <strong>{formatSar(lineTotal, locale)}</strong>
                  <button className="remove-button" type="button" onClick={() => cart.removeItem(item.sku)}><Trash2 size={16} />{isArabic ? "حذف" : "Remove"}</button>
                </div>
              </article>
            );
          })}
          <Link href={`/${locale}/products`} className="text-link"><Arrow size={17} />{isArabic ? "إضافة منتجات أخرى" : "Add more products"}</Link>
        </div>
        <aside className="order-summary-card">
          <p className="eyebrow">{isArabic ? "ملخص الطلب" : "Order summary"}</p>
          <h2>{isArabic ? "الإجمالي" : "Total"}</h2>
          <div className="minimum-meter large-meter"><div><span>{isArabic ? "عدد الكراتين" : "Total cases"}</span><strong>{cart.totalCases} / {MINIMUM_CASES}</strong></div><div className="meter-track" role="progressbar" aria-valuemin={0} aria-valuemax={MINIMUM_CASES} aria-valuenow={Math.min(MINIMUM_CASES, cart.totalCases)} aria-label={isArabic ? "التقدم نحو الحد الأدنى للطلب" : "Progress toward order minimum"}><span style={{ transform: `scaleX(${Math.min(1, cart.totalCases / MINIMUM_CASES)})` }} /></div>{!cart.minimumMet && <small>{isArabic ? `تحتاج إلى ${MINIMUM_CASES - cart.totalCases} كراتين إضافية` : `${MINIMUM_CASES - cart.totalCases} more cases required`}</small>}</div>
          <div className="summary-row"><span>{isArabic ? "المجموع الفرعي" : "Subtotal"}</span><strong>{formatSar(cart.subtotal, locale)}</strong></div>
          <div className="summary-row"><span>{isArabic ? "التوصيل" : "Delivery"}</span><strong>{isArabic ? "مجاني" : "Free"}</strong></div>
          <div className="summary-row total-row"><span>{isArabic ? "الإجمالي" : "Total"}</span><strong>{formatSar(cart.total, locale)}</strong></div>
          <p className="tax-note">{isArabic ? "الأسعار شاملة ضريبة القيمة المضافة" : "Prices include VAT"}</p>
          {cart.minimumMet ? <PendingLink className="primary-button full-width" href={`/${locale}/checkout`} pendingLabel={isArabic ? "جارٍ فتح صفحة الطلب…" : "Opening checkout…"}>{isArabic ? "متابعة لإتمام الطلب" : "Continue to checkout"}<Arrow size={18} /></PendingLink> : <button className="primary-button full-width disabled" disabled>{isArabic ? "الحد الأدنى ١٠ كراتين" : "10-case minimum"}</button>}
        </aside>
      </div>
    </section>
  );
}
