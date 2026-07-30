"use client";

import { motion, useReducedMotion } from "motion/react";
import {
  ArrowDown,
  BadgeCheck,
  Building2,
  Droplets,
  Factory,
  Headphones,
  Leaf,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { PendingLink } from "@/app/components/pending-link";
import Image from "next/image";
import { ProductCatalog } from "@/app/components/catalog";
import { useCart } from "@/app/components/cart-provider";
import { BRAND_SLOGAN, LOW_SODIUM_NOTE, Locale } from "@/app/lib/catalog";

export function HomePage({ locale }: { locale: Locale }) {
  const cart = useCart();
  const isArabic = locale === "ar";
  const reducedMotion = useReducedMotion();

  return (
    <>
      <section className="hero-section">
        <div className="hero-waterline" aria-hidden="true" />
        <div className="hero-bubbles" aria-hidden="true"><i /><i /><i /><i /></div>
        <div className="hero-copy">
          <motion.p className="hero-kicker" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
            <Sparkles size={16} /> {isArabic ? "من قلب المملكة إلى كل بيت" : "From the heart of Saudi Arabia to every home"}
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08, duration: 0.7 }}
          >
            {BRAND_SLOGAN[locale]}
          </motion.h1>
          <motion.p
            className="hero-sodium-note"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.14 }}
          >
            <BadgeCheck size={16} />
            {LOW_SODIUM_NOTE[locale]}
          </motion.p>
          <motion.p
            className="hero-description"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.18 }}
          >
            {isArabic
              ? "مياه آبار جوفية تُنتج بتقنيات متطورة وجودة موثوقة، بثلاث علامات صُممت لتناسب منزلك ومسجدك ومنشأتك."
              : "Groundwater well water produced with advanced technology and trusted quality, across three brands made for homes, mosques and hospitality."}
          </motion.p>
          <motion.div className="hero-actions" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.28 }}>
            <Link href={`/${locale}/products`} className="primary-button">
              {isArabic ? "اطلب مياهك الآن" : "Order your water"}
              <ArrowDown size={18} />
            </Link>
            <a href="#story" className="secondary-button">{isArabic ? "اكتشف تلال" : "Discover Telal"}</a>
          </motion.div>
          <motion.div className="hero-proof" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
            <span><Truck size={18} /><strong>{isArabic ? "توصيل مجاني" : "Free delivery"}</strong></span>
            <span><BadgeCheck size={18} /><strong>{isArabic ? "شامل الضريبة" : "VAT included"}</strong></span>
            <span><PackageCheck size={18} /><strong>{isArabic ? "من ١٠ كراتين" : "From 10 cases"}</strong></span>
          </motion.div>
        </div>

        <div className="hero-visual" aria-label={isArabic ? "منتجات مياه تلال ورود وحطين" : "Telal, Rode and Hiteen water products"}>
          <span className="hero-stage-glow" aria-hidden="true" />
          <span className="hero-stage-ring hero-stage-ring-one" aria-hidden="true" />
          <span className="hero-stage-ring hero-stage-ring-two" aria-hidden="true" />
          <span className="hero-stage-platform" aria-hidden="true" />

          {/* Each bottle has separate layout, entrance, and floating layers to prevent transform conflicts. */}
          <div className="hero-product hero-product-main">
            <motion.div
              className="hero-product-entrance"
              initial={reducedMotion ? false : { opacity: 0, y: 100, scale: 0.72 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: "spring", delay: 0.12, damping: 16, stiffness: 115 }}
            >
              <motion.img
                className="hero-product-image"
                src="/media/products/cutouts/telal-600-cutout.webp"
                alt={isArabic ? "قارورة مياه تلال" : "Telal Water bottle"}
                animate={reducedMotion ? { y: 0, rotate: 0 } : { y: [0, -14, 0], rotate: [-1.2, 1.2, -1.2] }}
                transition={{ duration: 5.2, repeat: Infinity, ease: "easeInOut" }}
                draggable={false}
              />
            </motion.div>
          </div>
          <div className="hero-product hero-product-rode">
            <motion.div
              className="hero-product-entrance"
              initial={reducedMotion ? false : { opacity: 0, x: isArabic ? -90 : 90, y: 38, scale: 0.8 }}
              animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
              transition={{ type: "spring", delay: 0.28, damping: 18, stiffness: 105 }}
            >
              <motion.img
                className="hero-product-image"
                src="/media/products/cutouts/rode-330-cutout.webp"
                alt={isArabic ? "قارورة مياه رود" : "Rode Water bottle"}
                animate={reducedMotion ? { y: 0, rotate: 7 } : { y: [0, -10, 0], rotate: [6, 8, 6] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut", delay: 0.35 }}
                draggable={false}
              />
            </motion.div>
          </div>
          <div className="hero-product hero-product-hiteen">
            <motion.div
              className="hero-product-entrance"
              initial={reducedMotion ? false : { opacity: 0, x: isArabic ? 90 : -90, y: 44, scale: 0.8 }}
              animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
              transition={{ type: "spring", delay: 0.38, damping: 18, stiffness: 105 }}
            >
              <motion.img
                className="hero-product-image"
                src="/media/products/cutouts/hiteen-330-cutout.webp"
                alt={isArabic ? "قارورة مياه حطين" : "Hiteen Water bottle"}
                animate={reducedMotion ? { y: 0, rotate: -7 } : { y: [0, -12, 0], rotate: [-6, -8, -6] }}
                transition={{ duration: 4.9, repeat: Infinity, ease: "easeInOut", delay: 0.7 }}
                draggable={false}
              />
            </motion.div>
          </div>
          <div className="hero-seal"><Droplets size={22} /><span>{isArabic ? "مياه آبار جوفية" : "Groundwater well"}</span></div>
        </div>

        <a href="#products" className="scroll-cue" aria-label={isArabic ? "انتقل للمنتجات" : "Scroll to products"}>
          <span>{isArabic ? "اكتشف" : "Explore"}</span><ArrowDown size={18} />
        </a>
      </section>

      <div className="trust-strip" aria-label={isArabic ? "مميزاتنا" : "Our strengths"}>
        <span><ShieldCheck />{isArabic ? "جودة موثوقة" : "Trusted quality"}</span>
        <span><Droplets />{isArabic ? "نقاء ثابت" : "Consistent purity"}</span>
        <span><Truck />{isArabic ? "توزيع متطور" : "Advanced distribution"}</span>
        <span><Leaf />{isArabic ? "نحو استدامة أفضل" : "Built for sustainability"}</span>
      </div>

      <ProductCatalog locale={locale} products={cart.products} />

      <section className="story-section" id="story">
        <div className="story-visual">
          <div className="story-image-card">
            <Image src="/media/products/cutouts/telal-case-600-cutout.webp" alt={isArabic ? "كرتون مياه تلال" : "Telal Water case"} width={1200} height={640} />
          </div>
          <motion.div className="story-stat" initial={{ opacity: 0, scale: 0.9 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }}>
            <strong>03</strong><span>{isArabic ? "علامات سعودية" : "Saudi water brands"}</span>
          </motion.div>
        </div>
        <div className="story-copy">
          <p className="eyebrow">{isArabic ? "عن مصنع مياه تلال" : "About Telal Water Factory"}</p>
          <h2>{isArabic ? "نصنع الثقة، قطرة بعد قطرة." : "Building trust, drop by drop."}</h2>
          <p>{isArabic ? "مصنع مياه تلال أحد المصانع السعودية الرائدة في إنتاج مياه الآبار الجوفية. نجمع بين التقنية المتقدمة والرقابة الدقيقة لنقدّم مياهًا صحية وآمنة بجودة ثابتة." : "Telal Water Factory is a leading Saudi producer of groundwater well water. Advanced technology and careful quality control come together to deliver safe, healthy water you can trust."}</p>
          <div className="mission-grid">
            <article><span>01</span><h3>{isArabic ? "رؤيتنا" : "Our vision"}</h3><p>{isArabic ? "ريادة صناعة المياه في المملكة بجودة وابتكار واستدامة." : "To lead Saudi Arabia's water industry through quality, innovation and sustainability."}</p></article>
            <article><span>02</span><h3>{isArabic ? "رسالتنا" : "Our mission"}</h3><p>{isArabic ? "توفير مياه نقية بمعايير عالية ودعم مجتمع صحي ومستدام." : "To provide pure water to high standards and support a healthy, sustainable society."}</p></article>
          </div>
          <div className="values-line"><span>{isArabic ? "الجودة" : "Quality"}</span><i /><span>{isArabic ? "المصداقية" : "Credibility"}</span><i /><span>{isArabic ? "الاستدامة" : "Sustainability"}</span><i /><span>{isArabic ? "الابتكار" : "Innovation"}</span></div>
        </div>
      </section>

      <section className="services-section">
        <div className="section-heading light-heading">
          <div><p className="eyebrow">{isArabic ? "خدماتنا" : "Our services"}</p><h2>{isArabic ? "من المصدر حتى بابك" : "From the source to your door"}</h2></div>
          <p>{isArabic ? "منظومة متكاملة لإنتاج وتعبئة وتوصيل المياه للأفراد والمنشآت." : "An integrated system for producing, packaging and delivering water to people and organizations."}</p>
        </div>
        <div className="services-grid">
          {[
            { icon: Factory, ar: "إنتاج مياه الآبار", en: "Groundwater production" },
            { icon: PackageCheck, ar: "تعبئة متعددة الأحجام", en: "Multi-size packaging" },
            { icon: Truck, ar: "توزيع موثوق", en: "Reliable distribution" },
            { icon: Headphones, ar: "خدمة عملاء", en: "Customer service" },
            { icon: Building2, ar: "حلول للمنشآت", en: "Corporate solutions" },
          ].map((service, index) => (
            <motion.article key={service.en} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: index * 0.06 }}>
              <span><service.icon /></span><strong>{isArabic ? service.ar : service.en}</strong><small>0{index + 1}</small>
            </motion.article>
          ))}
        </div>
      </section>

      <section className="film-section">
        <div className="film-copy">
          <p className="eyebrow">{isArabic ? "داخل مصنع تلال" : "Inside Telal Water"}</p>
          <h2>{isArabic ? "شاهد كيف يتحول النقاء إلى منتج تثق به." : "See how purity becomes a product you trust."}</h2>
          <p>{isArabic ? "جولة قصيرة داخل عالم الإنتاج والتعبئة والجودة." : "A short look into our production, packaging and quality journey."}</p>
        </div>
        <div className="film-frame">
          <video controls playsInline preload="metadata">
            <source src="/media/video/telal-company-film.mp4" type="video/mp4" />
          </video>
        </div>
      </section>

      <section className="order-cta">
        <div><p className="eyebrow">{isArabic ? "جاهز لطلبك؟" : "Ready to order?"}</p><h2>{isArabic ? "اختر فئتك، اطلب بحد أدنى ١٠ كراتين، والباقي علينا." : "Choose your category, order at least 10 cases, and leave the rest to us."}</h2></div>
        <PendingLink href={`/${locale}/products`} className="primary-button" pendingLabel={isArabic ? "جارٍ التحميل…" : "Loading…"}>{isArabic ? "ابدأ الطلب" : "Start your order"}<ArrowDown size={18} /></PendingLink>
      </section>
    </>
  );
}
