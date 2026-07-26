"use client";

import { CheckCircle2 } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import Link from "next/link";
import { Locale } from "@/app/lib/catalog";
import { TELAL_CONTACT } from "@/app/lib/contact";

export function OrderSuccess({ locale, orderNumber, demo }: { locale: Locale; orderNumber: string; demo: boolean }) {
  const isArabic = locale === "ar";
  return (
    <section className="success-page page-section">
      <div className="success-icon"><CheckCircle2 /></div>
      <p className="eyebrow">{isArabic ? "تم استلام طلبك" : "Order received"}</p>
      <h1>{isArabic ? "شكرًا لاختيارك مياه تلال" : "Thank you for choosing Telal Water"}</h1>
      <p>{isArabic ? "سيتواصل معك فريقنا لتأكيد وقت التوصيل. احتفظ برقم الطلب للرجوع إليه." : "Our team will contact you to confirm delivery. Keep your order number for reference."}</p>
      <div className="order-number"><span>{isArabic ? "رقم الطلب" : "Order number"}</span><strong>{orderNumber}</strong></div>
      {demo && <div className="demo-note">{isArabic ? "هذا طلب تجريبي للمعاينة المحلية ولم يُرسل إلى قاعدة البيانات أو الإشعارات." : "This is a local preview order and was not sent to the database or notification services."}</div>}
      <div className="success-actions"><a className="primary-button" href={`https://wa.me/${TELAL_CONTACT.whatsapp}`} target="_blank" rel="noreferrer"><FaWhatsapp size={19} />{isArabic ? "تواصل عبر واتساب" : "Contact on WhatsApp"}</a><Link className="secondary-button" href={`/${locale}`}>{isArabic ? "العودة للرئيسية" : "Back home"}</Link></div>
    </section>
  );
}
