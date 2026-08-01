"use client";

import { BadgeCheck, CheckCircle2, CreditCard, MapPinned, PackageCheck, PackageOpen, ShieldCheck, Star, Truck, WalletCards } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { FormEvent, useMemo, useState } from "react";
import { useCart } from "@/app/components/cart-provider";
import { TurnstileWidget } from "@/app/components/turnstile-widget";
import { CUSTOMER_CATEGORIES, formatSar, Locale } from "@/app/lib/catalog";
import { isValidSaudiMobile, sanitizeSaudiPhoneInput } from "@/app/lib/order-validation";
import { LocationCapture } from "@/app/components/location-capture";
import { startNavigationFeedback } from "@/app/components/navigation-feedback";
import type { Coordinates, SavedAddressDto } from "@/app/lib/customer-account";

type SubmitState = "idle" | "submitting" | "redirecting" | "error";
type CheckoutField = "fullName" | "email" | "phone" | "city" | "district" | "address" | "location" | "notes";
type FieldErrors = Partial<Record<CheckoutField, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Return all problems together so the customer can fix the form in one pass.
function validateCheckout(form: FormData, coordinates: Coordinates | null, isArabic: boolean): FieldErrors {
  const value = (field: CheckoutField) => String(form.get(field) ?? "").trim();
  const errors: FieldErrors = {};
  const fullName = value("fullName");
  const email = value("email");
  const phone = value("phone");
  const city = value("city");
  const district = value("district");
  const address = value("address");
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

  if (!coordinates) errors.location = isArabic ? "ثبّت موقع التوصيل باستخدام زر تحديد الموقع." : "Capture the delivery location using the location button.";

  if (notes.length > 500) errors.notes = isArabic ? "يجب ألا تتجاوز الملاحظات ٥٠٠ حرف." : "Delivery notes cannot exceed 500 characters.";

  return errors;
}

export function CheckoutPage({
  locale,
  turnstileSiteKey,
  turnstileRequired,
  customerProfile,
  savedAddresses,
}: {
  locale: Locale;
  turnstileSiteKey: string;
  turnstileRequired: boolean;
  customerProfile: { name: string; email: string; phone: string } | null;
  savedAddresses: SavedAddressDto[];
}) {
  const cart = useCart();
  const router = useRouter();
  const isArabic = locale === "ar";
  const [state, setState] = useState<SubmitState>("idle");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const defaultAddress = savedAddresses.find((address) => address.isDefault) ?? savedAddresses[0] ?? null;
  const [selectedAddressId, setSelectedAddressId] = useState(defaultAddress?.id ?? "");
  const [coordinates, setCoordinates] = useState<Coordinates | null>(defaultAddress?.coordinates ?? null);
  const [customerFields, setCustomerFields] = useState({
    fullName: customerProfile?.name ?? "",
    email: customerProfile?.email ?? "",
    phone: customerProfile?.phone ?? "",
  });
  const [deliveryFields, setDeliveryFields] = useState({
    city: defaultAddress?.city ?? "",
    district: defaultAddress?.district ?? "",
    address: defaultAddress?.fullAddress ?? "",
    notes: defaultAddress?.notes ?? "",
  });
  // Local development uses the same explicit bypass as login/signup. Production always starts
  // empty and cannot submit until Cloudflare returns a fresh, server-verifiable token.
  const [turnstileToken, setTurnstileToken] = useState(
    turnstileRequired ? "" : "local-development",
  );
  const [turnstileReset, setTurnstileReset] = useState(0);
  const categoryName = CUSTOMER_CATEGORIES.find((item) => item.id === cart.category)?.name[locale];
  const cartItems = cart.items;
  const getVariant = cart.getVariant;

  const orderLines = useMemo(
    () => cartItems.map((item) => ({ ...item, entry: getVariant(item.sku) })).filter((item) => item.entry),
    [cartItems, getVariant],
  );

  const chooseAddress = (address: SavedAddressDto) => {
    setSelectedAddressId(address.id);
    setDeliveryFields({
      city: address.city,
      district: address.district,
      address: address.fullAddress,
      notes: address.notes ?? "",
    });
    setCoordinates(address.coordinates);
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.city;
      delete next.district;
      delete next.address;
      delete next.location;
      return next;
    });
  };

  const submitOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!cart.category || !cart.minimumMet) {
      setError(isArabic ? "يجب أن يحتوي الطلب على ١٠ كراتين على الأقل." : "The order must contain at least 10 cases.");
      return;
    }
    if (turnstileRequired && !turnstileToken) {
      setError(isArabic ? "أكمل التحقق الأمني قبل إرسال الطلب." : "Complete the security check before placing the order.");
      return;
    }

    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const validationErrors = validateCheckout(form, coordinates, isArabic);
    const firstInvalidField = Object.keys(validationErrors)[0] as CheckoutField | undefined;
    if (firstInvalidField) {
      setState("error");
      setFieldErrors(validationErrors);
      setError(isArabic ? "راجع الحقول الموضحة أدناه ثم أرسل الطلب مرة أخرى." : "Correct the fields below, then place the order again.");
      if (firstInvalidField !== "location") {
        (formElement.elements.namedItem(firstInvalidField) as HTMLElement | null)?.focus();
      }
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
        coordinates,
        notes: form.get("notes"),
      },
      items: cart.items,
      turnstileToken,
    };

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { orderNumber?: string; error?: string; demo?: boolean };
      if (!response.ok || !result.orderNumber) throw new Error(result.error || (isArabic ? "تعذر إرسال الطلب." : "Could not place the order."));
      const successPath = `/${locale}/order/success/${result.orderNumber}${result.demo ? "?demo=1" : ""}`;
      // Set the redirect state before clearing the persisted cart. Otherwise checkout briefly
      // renders its genuine empty-cart state while the confirmation route is still loading.
      setState("redirecting");
      startNavigationFeedback(successPath);
      cart.clearCart();
      router.push(successPath);
    } catch (submitError) {
      setState("error");
      // Turnstile tokens are single-use. Remount only the production widget; localhost has no
      // widget and retains its non-secret development marker for the next attempt.
      if (turnstileRequired) {
        setTurnstileToken("");
        setTurnstileReset((value) => value + 1);
      }
      setError(submitError instanceof Error ? submitError.message : (isArabic ? "حدث خطأ غير متوقع." : "An unexpected error occurred."));
    }
  };

  if (cart.items.length === 0) {
    if (state === "redirecting") {
      return (
        <section className="empty-page-state page-section checkout-redirect-state" role="status" aria-live="assertive">
          <span><CheckCircle2 size={35} /></span>
          <h1>{isArabic ? "تم تسجيل طلبك بنجاح" : "Your order has been placed"}</h1>
          <p>{isArabic ? "جارٍ فتح صفحة تأكيد الطلب…" : "Opening your order confirmation…"}</p>
          <span className="inline-spinner" aria-hidden="true" />
        </section>
      );
    }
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
            <label className="full-field"><span>{isArabic ? "الاسم الكامل" : "Full name"}</span><input dir="auto" name="fullName" value={customerFields.fullName} onChange={(event) => setCustomerFields({ ...customerFields, fullName: event.target.value })} required minLength={3} autoComplete="name" aria-invalid={Boolean(fieldErrors.fullName)} placeholder={isArabic ? "الاسم الثلاثي" : "Your full name"} /></label>
            <label><span>{isArabic ? "البريد الإلكتروني" : "Email"}</span><input dir="ltr" name="email" value={customerFields.email} onChange={(event) => setCustomerFields({ ...customerFields, email: event.target.value })} required type="email" autoComplete="email" aria-invalid={Boolean(fieldErrors.email)} placeholder="name@example.com" /></label>
            <label><span>{isArabic ? "رقم الجوال" : "Mobile number"}</span><input dir="ltr" name="phone" value={customerFields.phone} onChange={(event) => setCustomerFields({ ...customerFields, phone: sanitizeSaudiPhoneInput(event.target.value) })} required type="tel" autoComplete="tel" inputMode="tel" maxLength={20} aria-invalid={Boolean(fieldErrors.phone)} placeholder={isArabic ? "+9665XXXXXXXX أو 05XXXXXXXX" : "+9665XXXXXXXX or 05XXXXXXXX"} /></label>
          </div>

          <div className="form-section-title"><span>02</span><div><h2>{isArabic ? "عنوان التوصيل" : "Delivery address"}</h2><p>{isArabic ? "التوصيل مجاني لجميع الطلبات." : "Delivery is free for every order."}</p></div></div>
          {savedAddresses.length > 0 && (
            <div className="checkout-saved-addresses" aria-label={isArabic ? "العناوين المحفوظة" : "Saved addresses"}>
              {savedAddresses.map((savedAddress) => (
                <button
                  key={savedAddress.id}
                  type="button"
                  className={selectedAddressId === savedAddress.id ? "is-selected" : ""}
                  onClick={() => chooseAddress(savedAddress)}
                >
                  <span><MapPinned size={18} /></span>
                  <div><strong>{savedAddress.label}</strong><small>{savedAddress.city} · {savedAddress.district}</small></div>
                  {savedAddress.isDefault && <em><Star size={11} />{isArabic ? "افتراضي" : "Default"}</em>}
                  {selectedAddressId === savedAddress.id && <CheckCircle2 size={17} />}
                </button>
              ))}
            </div>
          )}
          <div className="form-grid">
            <label><span>{isArabic ? "المدينة" : "City"}</span><input name="city" value={deliveryFields.city} onChange={(event) => { setDeliveryFields({ ...deliveryFields, city: event.target.value }); setSelectedAddressId(""); }} required autoComplete="address-level2" aria-invalid={Boolean(fieldErrors.city)} placeholder={isArabic ? "مثال: الرياض" : "e.g. Riyadh"} /></label>
            <label><span>{isArabic ? "الحي" : "District"}</span><input name="district" value={deliveryFields.district} onChange={(event) => { setDeliveryFields({ ...deliveryFields, district: event.target.value }); setSelectedAddressId(""); }} required autoComplete="address-level3" aria-invalid={Boolean(fieldErrors.district)} placeholder={isArabic ? "اسم الحي" : "District name"} /></label>
            <label className="full-field"><span>{isArabic ? "العنوان الكامل" : "Full address"}</span><textarea name="address" value={deliveryFields.address} onChange={(event) => { setDeliveryFields({ ...deliveryFields, address: event.target.value }); setSelectedAddressId(""); }} required rows={3} autoComplete="street-address" aria-invalid={Boolean(fieldErrors.address)} placeholder={isArabic ? "الشارع، رقم المبنى، أقرب معلم" : "Street, building number and nearest landmark"} /></label>
            <div className="full-field">
              <LocationCapture locale={locale} value={coordinates} showMapPreview onChange={(next) => {
                setCoordinates(next);
                setSelectedAddressId("");
                setFieldErrors((current) => {
                  const updated = { ...current };
                  delete updated.location;
                  return updated;
                });
              }} />
            </div>
            <label className="full-field"><span>{isArabic ? "ملاحظات التوصيل (اختياري)" : "Delivery notes (optional)"}</span><textarea name="notes" value={deliveryFields.notes} onChange={(event) => setDeliveryFields({ ...deliveryFields, notes: event.target.value })} rows={2} maxLength={500} placeholder={isArabic ? "أي تفاصيل تساعد مندوب التوصيل" : "Anything that helps the delivery driver"} /></label>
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
          {turnstileRequired && (
            <TurnstileWidget key={turnstileReset} siteKey={turnstileSiteKey} locale={locale} onToken={setTurnstileToken} />
          )}
          <button type="submit" className="primary-button full-width submit-order" disabled={state === "submitting" || !cart.minimumMet || (turnstileRequired && !turnstileToken)}>{state === "submitting" ? (isArabic ? "جارٍ تأكيد الطلب..." : "Placing order...") : (isArabic ? "تأكيد الطلب" : "Place order")}</button>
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
