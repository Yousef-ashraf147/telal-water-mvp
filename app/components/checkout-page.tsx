"use client";

import { BadgeCheck, CheckCircle2, CreditCard, LocateFixed, MapPin, PackageCheck, PackageOpen, ShieldCheck, Truck, WalletCards } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useState } from "react";
import { useCart } from "@/app/components/cart-provider";
import { CUSTOMER_CATEGORIES, findVariant, formatSar, Locale } from "@/app/lib/catalog";
import { isValidSaudiMobile, sanitizeSaudiPhoneInput } from "@/app/lib/order-validation";

type SubmitState = "idle" | "submitting" | "error";
type CheckoutField = "fullName" | "email" | "phone" | "city" | "district" | "address" | "locationUrl" | "notes";
type FieldErrors = Partial<Record<CheckoutField, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidWebUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

// Return all problems together so the customer can fix the form in one pass.
function validateCheckout(form: FormData, isArabic: boolean): FieldErrors {
  const value = (field: CheckoutField) => String(form.get(field) ?? "").trim();
  const errors: FieldErrors = {};
  const fullName = value("fullName");
  const email = value("email");
  const phone = value("phone");
  const city = value("city");
  const district = value("district");
  const address = value("address");
  const locationUrl = value("locationUrl");
  const notes = value("notes");

  if (!fullName) errors.fullName = isArabic ? "أدخل الاسم الكامل." : "Enter the customer's full name.";
  else if (fullName.length < 3) errors.fullName = isArabic ? "يجب أن يتكون الاسم من ٣ أحرف على الأقل." : "Full name must contain at least 3 characters.";

  if (!email) errors.email = isArabic ? "أدخل البريد الإلكتروني." : "Enter an email address.";
  else if (!EMAIL_PATTERN.test(email)) errors.email = isArabic ? "أدخل بريدًا إلكترونيًا صحيحًا مثل name@example.com." : "Enter a valid email such as name@example.com.";

  if (!phone) errors.phone = isArabic ? "أدخل رقم الجوال." : "Enter a mobile number.";
  else if (!isValidSaudiMobile(phone)) errors.phone = isArabic
    ? "أدخل رقمًا سعوديًا صحيحًا بصيغة 05XXXXXXXX أو +9665XXXXXXXX."
    : "Enter a Saudi number as 05XXXXXXXX or +9665XXXXXXXX.";

  if (!city) errors.city = isArabic ? "أدخل مدينة التوصيل." : "Enter the delivery city.";
  else if (city.length < 2) errors.city = isArabic ? "اسم المدينة قصير جدًا." : "City name is too short.";

  if (!district) errors.district = isArabic ? "أدخل اسم الحي." : "Enter the district name.";
  else if (district.length < 2) errors.district = isArabic ? "اسم الحي قصير جدًا." : "District name is too short.";

  if (!address) errors.address = isArabic ? "أدخل عنوان التوصيل الكامل." : "Enter the full delivery address.";
  else if (address.length < 5) errors.address = isArabic ? "أضف تفاصيل أكثر للعنوان، مثل الشارع ورقم المبنى." : "Add more address detail, such as the street and building number.";

  if (!locationUrl) errors.locationUrl = isArabic ? "أضف رابط الموقع أو استخدم زر تحديد موقعي." : "Add a map link or use the location button.";
  else if (!isValidWebUrl(locationUrl)) errors.locationUrl = isArabic ? "ألصق رابط موقع صحيحًا يبدأ بـ https://" : "Paste a valid location link beginning with https://";

  if (notes.length > 500) errors.notes = isArabic ? "يجب ألا تتجاوز الملاحظات ٥٠٠ حرف." : "Delivery notes cannot exceed 500 characters.";

  return errors;
}

export function CheckoutPage({ locale }: { locale: Locale }) {
  const cart = useCart();
  const router = useRouter();
  const isArabic = locale === "ar";
  const [state, setState] = useState<SubmitState>("idle");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [locationUrl, setLocationUrl] = useState("");
  const [locationStatus, setLocationStatus] = useState("");
  const categoryName = CUSTOMER_CATEGORIES.find((item) => item.id === cart.category)?.name[locale];

  const orderLines = useMemo(
    () => cart.items.map((item) => ({ ...item, entry: findVariant(item.sku) })).filter((item) => item.entry),
    [cart.items],
  );

  const useLocation = () => {
    if (!navigator.geolocation) {
      setLocationStatus(isArabic ? "المتصفح لا يدعم تحديد الموقع. الصق رابط الموقع يدويًا." : "Location is unavailable. Paste a map link manually.");
      return;
    }
    setLocationStatus(isArabic ? "جارٍ تحديد موقعك..." : "Locating you...");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const url = `https://www.google.com/maps?q=${coords.latitude},${coords.longitude}`;
        setLocationUrl(url);
        setLocationStatus(isArabic ? "تم حفظ موقعك بنجاح" : "Your location has been saved");
      },
      () => setLocationStatus(isArabic ? "تعذر تحديد الموقع. الصق رابط الموقع يدويًا." : "We could not locate you. Paste a map link manually."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const submitOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!cart.category || !cart.minimumMet) {
      setError(isArabic ? "يجب أن يحتوي الطلب على ١٠ كراتين على الأقل." : "The order must contain at least 10 cases.");
      return;
    }

    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const validationErrors = validateCheckout(form, isArabic);
    const firstInvalidField = Object.keys(validationErrors)[0] as CheckoutField | undefined;
    if (firstInvalidField) {
      setState("error");
      setFieldErrors(validationErrors);
      setError(isArabic ? "راجع الحقول الموضحة أدناه ثم أرسل الطلب مرة أخرى." : "Correct the fields below, then place the order again.");
      (formElement.elements.namedItem(firstInvalidField) as HTMLElement | null)?.focus();
      return;
    }

    setState("submitting");
    setFieldErrors({});
    setError("");

    const payload = {
      locale,
      customerCategory: cart.category,
      paymentMethod: form.get("paymentMethod"),
      idempotencyKey: crypto.randomUUID(),
      customer: {
        fullName: form.get("fullName"),
        email: form.get("email"),
        phone: sanitizeSaudiPhoneInput(String(form.get("phone") ?? "")),
      },
      delivery: {
        city: form.get("city"),
        district: form.get("district"),
        address: form.get("address"),
        locationUrl: form.get("locationUrl"),
        notes: form.get("notes"),
      },
      items: cart.items,
    };

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { orderNumber?: string; error?: string; demo?: boolean };
      if (!response.ok || !result.orderNumber) throw new Error(result.error || (isArabic ? "تعذر إرسال الطلب." : "Could not place the order."));
      cart.clearCart();
      router.push(`/${locale}/order/success/${result.orderNumber}${result.demo ? "?demo=1" : ""}`);
    } catch (submitError) {
      setState("error");
      setError(submitError instanceof Error ? submitError.message : (isArabic ? "حدث خطأ غير متوقع." : "An unexpected error occurred."));
    }
  };

  if (cart.items.length === 0) {
    return (
      <section className="empty-page-state page-section">
        <span><PackageOpen size={35} /></span><h1>{isArabic ? "لا يوجد طلب لإتمامه" : "There is no order to check out"}</h1><p>{isArabic ? "ابدأ باختيار منتجاتك أولاً." : "Start by choosing your products."}</p><Link href={`/${locale}/products`} className="primary-button">{isArabic ? "عرض المنتجات" : "Browse products"}</Link>
      </section>
    );
  }

  return (
    <section className="checkout-page page-section">
      <div className="page-title-row"><div><p className="eyebrow">{isArabic ? "الخطوة الأخيرة" : "Final step"}</p><h1>{isArabic ? "بيانات التوصيل" : "Delivery details"}</h1><p>{isArabic ? "أدخل بياناتك وسنرسل الطلب مباشرة لفريق مياه تلال." : "Enter your information and we'll send the order directly to the Telal Water team."}</p></div><div className="secure-checkout"><CheckCircle2 size={18} /><span>{isArabic ? "طلب آمن ومؤكد" : "Secure order"}</span></div></div>
      <form className="checkout-layout" onSubmit={submitOrder} noValidate onInput={(event) => {
        const field = (event.target as HTMLInputElement | HTMLTextAreaElement).name as CheckoutField;
        if (!field || !fieldErrors[field]) return;
        const next = { ...fieldErrors };
        delete next[field];
        setFieldErrors(next);
        if (Object.keys(next).length === 0) setError("");
      }}>
        <div className="checkout-form-card">
          <div className="form-section-title"><span>01</span><div><h2>{isArabic ? "معلومات العميل" : "Customer information"}</h2><p>{isArabic ? "سنستخدمها لتأكيد الطلب والتوصيل." : "Used to confirm and deliver your order."}</p></div></div>
          <div className="form-grid">
            <label className="full-field"><span>{isArabic ? "الاسم الكامل" : "Full name"}</span><input name="fullName" required minLength={3} autoComplete="name" aria-invalid={Boolean(fieldErrors.fullName)} placeholder={isArabic ? "الاسم الثلاثي" : "Your full name"} /></label>
            <label><span>{isArabic ? "البريد الإلكتروني" : "Email"}</span><input name="email" required type="email" autoComplete="email" aria-invalid={Boolean(fieldErrors.email)} placeholder="name@example.com" /></label>
            <label><span>{isArabic ? "رقم الجوال" : "Mobile number"}</span><input name="phone" required type="tel" autoComplete="tel" inputMode="tel" maxLength={20} aria-invalid={Boolean(fieldErrors.phone)} placeholder={isArabic ? "+9665XXXXXXXX أو 05XXXXXXXX" : "+9665XXXXXXXX or 05XXXXXXXX"} /></label>
          </div>

          <div className="form-section-title"><span>02</span><div><h2>{isArabic ? "عنوان التوصيل" : "Delivery address"}</h2><p>{isArabic ? "التوصيل مجاني لجميع الطلبات." : "Delivery is free for every order."}</p></div></div>
          <div className="form-grid">
            <label><span>{isArabic ? "المدينة" : "City"}</span><input name="city" required autoComplete="address-level2" aria-invalid={Boolean(fieldErrors.city)} placeholder={isArabic ? "مثال: الرياض" : "e.g. Riyadh"} /></label>
            <label><span>{isArabic ? "الحي" : "District"}</span><input name="district" required autoComplete="address-level3" aria-invalid={Boolean(fieldErrors.district)} placeholder={isArabic ? "اسم الحي" : "District name"} /></label>
            <label className="full-field"><span>{isArabic ? "العنوان الكامل" : "Full address"}</span><textarea name="address" required rows={3} autoComplete="street-address" aria-invalid={Boolean(fieldErrors.address)} placeholder={isArabic ? "الشارع، رقم المبنى، أقرب معلم" : "Street, building number and nearest landmark"} /></label>
            <label className="full-field location-field"><span>{isArabic ? "رابط الموقع" : "Location link"}</span><div><input name="locationUrl" value={locationUrl} onChange={(event) => setLocationUrl(event.target.value)} type="url" required aria-invalid={Boolean(fieldErrors.locationUrl)} placeholder="https://maps.google.com/..." /><button type="button" onClick={useLocation}><LocateFixed size={17} />{isArabic ? "استخدم موقعي" : "Use my location"}</button></div>{locationStatus && <small><MapPin size={14} />{locationStatus}</small>}</label>
            <label className="full-field"><span>{isArabic ? "ملاحظات التوصيل (اختياري)" : "Delivery notes (optional)"}</span><textarea name="notes" rows={2} maxLength={500} placeholder={isArabic ? "أي تفاصيل تساعد مندوب التوصيل" : "Anything that helps the delivery driver"} /></label>
          </div>

          <div className="form-section-title"><span>03</span><div><h2>{isArabic ? "طريقة الدفع" : "Payment method"}</h2><p>{isArabic ? "الدفع عند الاستلام نقدًا أو ببطاقة مدى." : "Pay on delivery with cash or a debit card."}</p></div></div>
          <div className="payment-options">
            <label><input type="radio" name="paymentMethod" value="cash" defaultChecked /><span><WalletCards /><strong>{isArabic ? "نقدًا عند الاستلام" : "Cash on delivery"}</strong><small>{isArabic ? "ادفع للمندوب نقدًا" : "Pay the driver in cash"}</small></span></label>
            <label><input type="radio" name="paymentMethod" value="debit" /><span><CreditCard /><strong>{isArabic ? "بطاقة مدى عند الاستلام" : "Debit card on delivery"}</strong><small>{isArabic ? "الدفع عبر جهاز الشبكة" : "Pay using the driver's terminal"}</small></span></label>
          </div>

          {error && <div className="form-error" role="alert" aria-live="polite">
            <strong>{error}</strong>
            {Object.keys(fieldErrors).length > 0 && <ul>{Object.entries(fieldErrors).map(([field, message]) => <li key={field}>{message}</li>)}</ul>}
          </div>}
          <button type="submit" className="primary-button full-width submit-order" disabled={state === "submitting" || !cart.minimumMet}>{state === "submitting" ? (isArabic ? "جارٍ تأكيد الطلب..." : "Placing order...") : (isArabic ? "تأكيد الطلب" : "Place order")}</button>
        </div>

        <aside className="checkout-summary">
          <div className="checkout-summary-header">
            <div><p className="eyebrow">{isArabic ? "مراجعة الطلب" : "Order review"}</p><h2>{isArabic ? "ملخص طلبك" : "Your order summary"}</h2></div>
            <span><PackageCheck size={24} /></span>
          </div>

          <div className="checkout-category-card">
            <span><small>{isArabic ? "فئة التسعير" : "Pricing category"}</small><strong>{categoryName}</strong></span>
            <Link href={`/${locale}/cart`}>{isArabic ? "تعديل السلة" : "Edit cart"}</Link>
          </div>

          <div className="checkout-lines">
            {orderLines.map((item) => item.entry && (
              <article key={item.sku} className="checkout-line">
                <div className="checkout-line-image"><Image src={item.entry.variant.image} alt={item.entry.product.name[locale]} width={58} height={76} unoptimized /></div>
                <div className="checkout-line-copy">
                  <strong>{item.entry.product.name[locale]}</strong>
                  <small>{item.entry.variant.sizeMl} {isArabic ? "مل" : "ml"} · {item.entry.variant.bottlesPerCase} {isArabic ? "قارورة" : "bottles"}</small>
                  <span>{item.quantity} × {isArabic ? "كرتون" : "case"}</span>
                </div>
                <strong className="checkout-line-price">{formatSar(item.entry.variant.prices[cart.category!] * item.quantity, locale)}</strong>
              </article>
            ))}
          </div>

          <div className="checkout-totals">
            <div><span>{isArabic ? "عدد الكراتين" : "Cases"}</span><strong>{cart.totalCases}</strong></div>
            <div><span>{isArabic ? "رسوم التوصيل" : "Delivery fee"}</span><strong className="free-delivery">{isArabic ? "مجاني" : "Free"}</strong></div>
          </div>
          <div className="checkout-grand-total"><span>{isArabic ? "الإجمالي" : "Total"}<small>{isArabic ? "شامل ضريبة القيمة المضافة" : "VAT included"}</small></span><strong>{formatSar(cart.total, locale)}</strong></div>

          <div className="checkout-benefits">
            <span><Truck size={17} />{isArabic ? "توصيل مجاني" : "Free delivery"}</span>
            <span><BadgeCheck size={17} />{isArabic ? "السعر شامل الضريبة" : "VAT included"}</span>
            <span><ShieldCheck size={17} />{isArabic ? "بياناتك محفوظة" : "Your details are protected"}</span>
          </div>
        </aside>
      </form>
    </section>
  );
}
