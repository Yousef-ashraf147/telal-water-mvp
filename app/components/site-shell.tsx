"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Languages,
  Menu,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useCart } from "@/app/components/cart-provider";
import { AccountMenu } from "@/app/components/account-menu";
import { NavigationFeedback } from "@/app/components/navigation-feedback";
import { PendingLink } from "@/app/components/pending-link";
import { TELAL_CONTACT } from "@/app/lib/contact";
import {
  BRAND_SLOGAN,
  CUSTOMER_CATEGORIES,
  formatSar,
  Locale,
  MINIMUM_CASES,
} from "@/app/lib/catalog";

export function SiteShell({
  locale,
  children,
}: {
  locale: Locale;
  children: React.ReactNode;
}) {
  const isArabic = locale === "ar";
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const cart = useCart();

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = isArabic ? "rtl" : "ltr";
  }, [isArabic, locale]);

  // Treat the mobile navigation like a dialog: prevent background scrolling and support Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  const otherLocalePath = useMemo(() => {
    const parts = pathname.split("/");
    parts[1] = isArabic ? "en" : "ar";
    return parts.join("/") || (isArabic ? "/en" : "/ar");
  }, [isArabic, pathname]);

  const labels = isArabic
    ? {
        home: "الرئيسية",
        products: "منتجاتنا",
        story: "قصتنا",
        contact: "تواصل معنا",
        cart: "السلة",
        language: "English",
      }
    : {
        home: "Home",
        products: "Products",
        story: "Our story",
        contact: "Contact",
        cart: "Cart",
        language: "العربية",
      };

  return (
    <div className="site-shell" dir={isArabic ? "rtl" : "ltr"}>
      <NavigationFeedback locale={locale} />
      <header className="site-header">
        <Link href={`/${locale}`} className="brand-lockup" aria-label={labels.home}>
          <span className="navbar-logo" aria-hidden="true">
            <Image
              src="/media/brand/telal-water-logo.webp"
              alt=""
              width={76}
              height={76}
              priority
              unoptimized
            />
          </span>
          <span>
            <strong>{isArabic ? "مياه تلال" : "Telal Water"}</strong>
            <small>{BRAND_SLOGAN[locale]}</small>
          </span>
        </Link>

        <nav className="desktop-nav" aria-label={isArabic ? "التنقل الرئيسي" : "Primary navigation"}>
          <Link href={`/${locale}`}>{labels.home}</Link>
          <Link href={`/${locale}/products`}>{labels.products}</Link>
          <Link href={`/${locale}#story`}>{labels.story}</Link>
          <Link href={`/${locale}#contact`}>{labels.contact}</Link>
        </nav>

        <div className="header-actions">
          <AccountMenu locale={locale} />
          <Link href={otherLocalePath} className="icon-text-button language-button">
            <Languages size={18} />
            <span>{labels.language}</span>
          </Link>
          <button
            type="button"
            className="cart-button"
            onClick={() => cart.setCartOpen(true)}
            aria-label={`${labels.cart}: ${cart.totalCases}`}
          >
            <ShoppingBag size={20} />
            <span>{cart.totalCases}</span>
          </button>
          <button
            type="button"
            className="mobile-menu-button"
            onClick={() => setMenuOpen((value) => !value)}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            aria-label={isArabic ? "فتح القائمة" : "Open menu"}
          >
            {menuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <>
            <motion.button
              type="button"
              className="mobile-nav-backdrop"
              aria-label={isArabic ? "إغلاق القائمة" : "Close menu"}
              onClick={() => setMenuOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
            <motion.nav
              id="mobile-navigation"
              className="mobile-nav"
              aria-label={isArabic ? "التنقل على الجوال" : "Mobile navigation"}
              initial={{ opacity: 0, y: -14, scale: .98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: .98 }}
              transition={{ duration: .2, ease: "easeOut" }}
            >
              <div className="mobile-nav-heading">
                <div>
                  <small>{isArabic ? "القائمة" : "Menu"}</small>
                  <strong>{isArabic ? "إلى أين تريد الذهاب؟" : "Where would you like to go?"}</strong>
                </div>
                <button type="button" onClick={() => setMenuOpen(false)} aria-label={isArabic ? "إغلاق" : "Close"}>
                  <X size={19} />
                </button>
              </div>
              <div className="mobile-nav-links">
                <Link className={pathname === `/${locale}` ? "is-active" : ""} href={`/${locale}`} onClick={() => setMenuOpen(false)}>{labels.home}</Link>
                <Link className={pathname.startsWith(`/${locale}/products`) ? "is-active" : ""} href={`/${locale}/products`} onClick={() => setMenuOpen(false)}>{labels.products}</Link>
                <Link href={`/${locale}#story`} onClick={() => setMenuOpen(false)}>{labels.story}</Link>
                <Link href={`/${locale}#contact`} onClick={() => setMenuOpen(false)}>{labels.contact}</Link>
              </div>
              <Link href={otherLocalePath} className="mobile-language-link" onClick={() => setMenuOpen(false)}>
                <Languages size={18} />
                <span>{labels.language}</span>
              </Link>
            </motion.nav>
          </>
        )}
      </AnimatePresence>

      <main>{children}</main>
      <SiteFooter locale={locale} />
      <CartDrawer locale={locale} />

      <div className="floating-contact" aria-label={isArabic ? "خيارات التواصل" : "Contact options"}>
        <a href={`tel:${TELAL_CONTACT.international}`} aria-label={isArabic ? "اتصل بنا" : "Call us"}>
          <Phone size={19} />
        </a>
        <a
          href={`https://wa.me/${TELAL_CONTACT.whatsapp}`}
          target="_blank"
          rel="noreferrer"
          className="whatsapp-fab"
          aria-label={isArabic ? "واتساب" : "WhatsApp"}
        >
          <FaWhatsapp size={22} />
        </a>
      </div>
    </div>
  );
}

function CartDrawer({ locale }: { locale: Locale }) {
  const cart = useCart();
  const isArabic = locale === "ar";
  const reducedMotion = useReducedMotion();
  const categoryName = CUSTOMER_CATEGORIES.find((category) => category.id === cart.category)?.name[locale];
  const Arrow = isArabic ? ArrowLeft : ArrowRight;

  return (
    <AnimatePresence>
      {cart.isCartOpen && (
        <>
          <motion.button
            type="button"
            className="drawer-backdrop"
            aria-label={isArabic ? "إغلاق السلة" : "Close cart"}
            onClick={() => cart.setCartOpen(false)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.aside
            className="cart-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-drawer-title"
            initial={{ x: isArabic ? "-100%" : "100%" }}
            animate={{ x: 0 }}
            exit={{ x: isArabic ? "-100%" : "100%" }}
            transition={reducedMotion ? { duration: 0 } : { type: "spring", damping: 28, stiffness: 280 }}
          >
            <div className="drawer-header">
              <div>
                <p className="eyebrow">{isArabic ? "طلبك" : "Your order"}</p>
                <h2 id="cart-drawer-title">{isArabic ? "سلة المياه" : "Water cart"}</h2>
              </div>
              <button type="button" onClick={() => cart.setCartOpen(false)} aria-label={isArabic ? "إغلاق" : "Close"}>
                <X />
              </button>
            </div>

            {cart.category && (
              <div className="cart-category-pill">
                <span>{isArabic ? "فئة الطلب" : "Order category"}</span>
                <strong>{categoryName}</strong>
              </div>
            )}

            <div className="drawer-items">
              {cart.items.length === 0 ? (
                <div className="empty-cart">
                  <span><ShoppingBag size={28} /></span>
                  <h3>{isArabic ? "السلة بانتظارك" : "Your cart is waiting"}</h3>
                  <p>{isArabic ? "اختر فئة الطلب ثم أضف منتجاتك المفضلة." : "Choose an order category, then add your preferred products."}</p>
                  <Link href={`/${locale}/products`} onClick={() => cart.setCartOpen(false)} className="text-link">
                    {isArabic ? "استعرض المنتجات" : "Browse products"} <Arrow size={17} />
                  </Link>
                </div>
              ) : (
                cart.items.map((item) => {
                  const entry = cart.getVariant(item.sku);
                  if (!entry) return null;
                  return (
                    <article key={item.sku} className="drawer-item">
                      <div className="drawer-item-image">
                        {/* Keep drawer thumbnails on the same direct asset path as checkout.
                            This supports both bundled product images and runtime R2 uploads. */}
                        <Image
                          src={entry.variant.image}
                          alt={entry.product.name[locale]}
                          width={90}
                          height={110}
                          unoptimized
                        />
                      </div>
                      <div className="drawer-item-copy">
                        <strong>{entry.product.name[locale]}</strong>
                        <small>{entry.variant.sizeMl} {isArabic ? "مل" : "ml"} · {entry.variant.bottlesPerCase} {isArabic ? "قارورة" : "bottles"}</small>
                        <div className="quantity-control compact">
                          <button type="button" onClick={() => cart.updateQuantity(item.sku, item.quantity - 1)} aria-label={isArabic ? "تقليل" : "Decrease"}><Minus size={14} /></button>
                          <span>{item.quantity}</span>
                          <button type="button" onClick={() => cart.updateQuantity(item.sku, item.quantity + 1)} aria-label={isArabic ? "زيادة" : "Increase"}><Plus size={14} /></button>
                        </div>
                      </div>
                      <div className="drawer-item-price">
                        <strong>{formatSar((entry.variant.prices[cart.category!] ?? 0) * item.quantity, locale)}</strong>
                        <button type="button" onClick={() => cart.removeItem(item.sku)} aria-label={isArabic ? "حذف" : "Remove"}><Trash2 size={15} /></button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>

            {cart.items.length > 0 && (
              <div className="drawer-summary">
                <div className="minimum-meter">
                  <div>
                    <span>{isArabic ? "الحد الأدنى" : "Minimum order"}</span>
                    <strong>{cart.totalCases} / {MINIMUM_CASES} {isArabic ? "كراتين" : "cases"}</strong>
                  </div>
                  <div className="meter-track" role="progressbar" aria-valuemin={0} aria-valuemax={MINIMUM_CASES} aria-valuenow={Math.min(MINIMUM_CASES, cart.totalCases)} aria-label={isArabic ? "التقدم نحو الحد الأدنى للطلب" : "Progress toward order minimum"}><span style={{ transform: `scaleX(${Math.min(1, cart.totalCases / MINIMUM_CASES)})` }} /></div>
                  {!cart.minimumMet && <small>{isArabic ? `أضف ${MINIMUM_CASES - cart.totalCases} كراتين لإتمام الطلب` : `Add ${MINIMUM_CASES - cart.totalCases} more cases to checkout`}</small>}
                </div>
                <div className="summary-row"><span>{isArabic ? "التوصيل" : "Delivery"}</span><strong>{isArabic ? "مجاني" : "Free"}</strong></div>
                <div className="summary-row total-row"><span>{isArabic ? "الإجمالي" : "Total"}</span><strong>{formatSar(cart.total, locale)}</strong></div>
                <p className="tax-note">{isArabic ? "جميع الأسعار شاملة ضريبة القيمة المضافة" : "All prices include VAT"}</p>
                {/* The drawer closes on click, so without a pending state the whole UI just
                    vanishes and nothing appears to happen until the next route paints. */}
                <PendingLink
                  href={cart.minimumMet ? `/${locale}/checkout` : `/${locale}/cart`}
                  className="primary-button full-width"
                  onNavigate={() => cart.setCartOpen(false)}
                  pendingLabel={isArabic ? "جارٍ التحميل…" : "Loading…"}
                >
                  {cart.minimumMet ? (isArabic ? "إتمام الطلب" : "Checkout") : (isArabic ? "عرض السلة" : "View cart")}
                  <Arrow size={18} />
                </PendingLink>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function SiteFooter({ locale }: { locale: Locale }) {
  const isArabic = locale === "ar";
  return (
    <footer className="site-footer" id="contact">
      <div className="footer-brand">
        <span className="footer-logo-frame">
          <Image
            src="/media/brand/telal-water-logo.webp"
            alt={isArabic ? "شعار مياه تلال" : "Telal Water logo"}
            width={120}
            height={120}
            unoptimized
          />
        </span>
        <div>
          <strong>{isArabic ? "مصنع مياه تلال" : "Telal Water Factory"}</strong>
          <p>{isArabic ? "مياه نقية. جودة موثوقة. توزيع يصل إليك." : "Pure water. Trusted quality. Distribution that reaches you."}</p>
        </div>
      </div>
      <div className="footer-contact">
        <a className="ltr-number" dir="ltr" href={`tel:${TELAL_CONTACT.international}`}>{TELAL_CONTACT.display}</a>
        <a href={`https://wa.me/${TELAL_CONTACT.whatsapp}`} target="_blank" rel="noreferrer"><FaWhatsapp size={17} /><span>WhatsApp</span></a>
      </div>
      <div className="footer-addresses">
        <p><strong>{isArabic ? "المصنع" : "Factory"}</strong><br />{isArabic ? "الخرج - المدينة الصناعية" : "Al-Kharj Industrial City"}</p>
        <p><strong>{isArabic ? "الإدارة العامة" : "General administration"}</strong><br />{isArabic ? "طريق صلاح الدين الأيوبي - حي الملز" : "Salah Al-Din Al-Ayyubi Rd, Al-Malaz"}</p>
      </div>
      <p className="footer-legal">© {new Date().getFullYear()} {isArabic ? "مياه تلال. جميع الحقوق محفوظة." : "Telal Water. All rights reserved."}</p>
    </footer>
  );
}
