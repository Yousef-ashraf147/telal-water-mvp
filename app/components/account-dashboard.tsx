"use client";

import { FormEvent, useState } from "react";
import {
  Check,
  CircleUserRound,
  Edit3,
  Home,
  MailCheck,
  MapPin,
  Plus,
  Save,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { LocationCapture } from "@/app/components/location-capture";
import type { Coordinates, SavedAddressDto } from "@/app/lib/customer-account";
import { isValidSaudiMobile, sanitizeSaudiPhoneInput } from "@/app/lib/order-validation";
import type { Locale } from "@/app/lib/catalog";

type Profile = {
  name: string;
  email: string;
  phone: string;
  emailVerified: boolean;
};

type AddressDraft = {
  id?: string;
  label: string;
  city: string;
  district: string;
  fullAddress: string;
  notes: string;
  coordinates: Coordinates | null;
  isDefault: boolean;
};

type AddressValidationField = "label" | "city" | "district" | "fullAddress" | "notes" | "coordinates";
type AddressValidationErrors = Partial<Record<AddressValidationField, string>>;

const EMPTY_ADDRESS: AddressDraft = {
  label: "",
  city: "",
  district: "",
  fullAddress: "",
  notes: "",
  coordinates: null,
  isDefault: false,
};

// Keep these rules aligned with addressInputSchema so invalid data is explained before a request.
function validateAddressDraft(draft: AddressDraft, isArabic: boolean): AddressValidationErrors {
  const errors: AddressValidationErrors = {};
  const label = draft.label.trim();
  const city = draft.city.trim();
  const district = draft.district.trim();
  const fullAddress = draft.fullAddress.trim();
  const notes = draft.notes.trim();

  if (!label) errors.label = isArabic ? "أدخل اسمًا للعنوان، مثل المنزل أو العمل." : "Enter an address label, such as Home or Work.";
  else if (label.length < 2) errors.label = isArabic ? "يجب أن يتكون اسم العنوان من حرفين على الأقل." : "Address label must contain at least 2 characters.";
  else if (label.length > 40) errors.label = isArabic ? "اسم العنوان يجب ألا يتجاوز ٤٠ حرفًا." : "Address label cannot exceed 40 characters.";

  if (!city) errors.city = isArabic ? "أدخل اسم المدينة." : "Enter the city.";
  else if (city.length < 2) errors.city = isArabic ? "اسم المدينة يجب أن يتكون من حرفين على الأقل." : "City must contain at least 2 characters.";
  else if (city.length > 100) errors.city = isArabic ? "اسم المدينة يجب ألا يتجاوز ١٠٠ حرف." : "City cannot exceed 100 characters.";

  if (!district) errors.district = isArabic ? "أدخل اسم الحي." : "Enter the district.";
  else if (district.length < 2) errors.district = isArabic ? "اسم الحي يجب أن يتكون من حرفين على الأقل." : "District must contain at least 2 characters.";
  else if (district.length > 100) errors.district = isArabic ? "اسم الحي يجب ألا يتجاوز ١٠٠ حرف." : "District cannot exceed 100 characters.";

  if (!fullAddress) errors.fullAddress = isArabic ? "أدخل العنوان الكامل بالتفصيل." : "Enter the complete delivery address.";
  else if (fullAddress.length < 5) errors.fullAddress = isArabic ? "اكتب عنوانًا أوضح من ٥ أحرف على الأقل." : "Enter a clearer address containing at least 5 characters.";
  else if (fullAddress.length > 500) errors.fullAddress = isArabic ? "العنوان الكامل يجب ألا يتجاوز ٥٠٠ حرف." : "Full address cannot exceed 500 characters.";

  if (notes.length > 500) errors.notes = isArabic ? "ملاحظات التوصيل يجب ألا تتجاوز ٥٠٠ حرف." : "Delivery notes cannot exceed 500 characters.";
  if (!draft.coordinates) errors.coordinates = isArabic ? "ثبّت موقع التوصيل باستخدام زر تحديد الموقع." : "Capture the delivery location using the location button.";

  return errors;
}

export function AccountDashboard({
  locale,
  initialProfile,
  initialAddresses,
}: {
  locale: Locale;
  initialProfile: Profile;
  initialAddresses: SavedAddressDto[];
}) {
  const isArabic = locale === "ar";
  const [profile, setProfile] = useState(initialProfile);
  const [profileDraft, setProfileDraft] = useState(initialProfile);
  const [editingProfile, setEditingProfile] = useState(false);
  const [addresses, setAddresses] = useState(initialAddresses);
  const [draft, setDraft] = useState<AddressDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [addressErrors, setAddressErrors] = useState<AddressValidationErrors>({});

  function updateAddressField<K extends AddressValidationField>(field: K, value: AddressDraft[K]) {
    setDraft((current) => current ? { ...current, [field]: value } : current);
    setAddressErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    setError("");
  }

  function openAddress(nextDraft: AddressDraft) {
    setDraft(nextDraft);
    setAddressErrors({});
    setError("");
    setMessage("");
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (profileDraft.name.trim().length < 3) {
      return setError(isArabic ? "أدخل اسمًا كاملاً من ٣ أحرف على الأقل." : "Enter a full name of at least 3 characters.");
    }
    if (!isValidSaudiMobile(profileDraft.phone)) {
      return setError(isArabic ? "أدخل رقم جوال سعودي صحيحًا." : "Enter a valid Saudi mobile number.");
    }
    setBusy(true);
    const response = await fetch("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "Accept-Language": locale },
      body: JSON.stringify({
        name: profileDraft.name,
        phone: sanitizeSaudiPhoneInput(profileDraft.phone),
      }),
    });
    const result = await response.json().catch(() => ({})) as { profile?: Profile; error?: string };
    setBusy(false);
    if (!response.ok || !result.profile) {
      return setError(isArabic ? "تعذر حفظ البيانات. راجع الحقول وحاول مرة أخرى." : (result.error ?? "Could not save your profile."));
    }
    setProfile({ ...profile, ...result.profile });
    setProfileDraft({ ...profile, ...result.profile });
    setEditingProfile(false);
    setMessage(isArabic ? "تم تحديث بيانات حسابك." : "Your profile has been updated.");
  }

  function editAddress(address: SavedAddressDto) {
    openAddress({
      id: address.id,
      label: address.label,
      city: address.city,
      district: address.district,
      fullAddress: address.fullAddress,
      notes: address.notes ?? "",
      coordinates: address.coordinates,
      isDefault: address.isDefault,
    });
  }

  async function saveAddress(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setError("");
    const validationErrors = validateAddressDraft(draft, isArabic);
    if (Object.keys(validationErrors).length > 0) {
      setAddressErrors(validationErrors);
      setError(isArabic ? "راجع الحقول الموضحة أدناه قبل حفظ العنوان." : "Review the highlighted fields before saving the address.");
      const firstInvalidField = Object.keys(validationErrors)[0];
      requestAnimationFrame(() => {
        const field = document.querySelector<HTMLElement>(`[data-address-field="${firstInvalidField}"]`);
        (field?.querySelector("input, textarea, button") as HTMLElement | null)?.focus();
      });
      return;
    }

    setAddressErrors({});
    setBusy(true);
    const response = await fetch(
      draft.id ? `/api/account/addresses/${encodeURIComponent(draft.id)}` : "/api/account/addresses",
      {
        method: draft.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", "Accept-Language": locale },
        body: JSON.stringify({
          ...draft,
          id: undefined,
          label: draft.label.trim(),
          city: draft.city.trim(),
          district: draft.district.trim(),
          fullAddress: draft.fullAddress.trim(),
          notes: draft.notes.trim(),
        }),
      },
    );
    const result = await response.json().catch(() => ({})) as { address?: SavedAddressDto; error?: string };
    setBusy(false);
    if (!response.ok || !result.address) {
      return setError(
        isArabic
          ? response.status === 409
            ? "يمكنك حفظ ١٠ عناوين كحد أقصى."
            : "تعذر حفظ العنوان. راجع البيانات وحاول مرة أخرى."
          : (result.error ?? "Could not save the address."),
      );
    }
    setAddresses((current) => {
      const next = draft.id
        ? current.map((address) => address.id === result.address!.id ? result.address! : address)
        : [result.address!, ...current];
      return result.address!.isDefault
        ? next.map((address) => ({ ...address, isDefault: address.id === result.address!.id }))
        : next;
    });
    setDraft(null);
    setAddressErrors({});
    setMessage(isArabic ? "تم حفظ عنوان التوصيل." : "Delivery address saved.");
  }

  async function deleteAddress(address: SavedAddressDto) {
    if (!window.confirm(isArabic ? `حذف عنوان «${address.label}»؟` : `Delete “${address.label}”?`)) return;
    setBusy(true);
    const response = await fetch(`/api/account/addresses/${encodeURIComponent(address.id)}`, {
      method: "DELETE",
      headers: { "Accept-Language": locale },
    });
    const result = await response.json().catch(() => ({})) as { error?: string };
    setBusy(false);
    if (!response.ok) {
      return setError(isArabic ? "تعذر حذف العنوان. حاول مرة أخرى." : (result.error ?? "Could not delete the address."));
    }
    setAddresses((current) => {
      const remaining = current.filter((item) => item.id !== address.id);
      if (address.isDefault && remaining.length) remaining[0] = { ...remaining[0], isDefault: true };
      return remaining;
    });
  }

  return (
    <>
      {(message || error) && (
        <div className={`account-toast ${error ? "is-error" : "is-success"}`} role={error ? "alert" : "status"}>
          {error ? <X size={18} /> : <Check size={18} />}
          <span>{error || message}</span>
          <button type="button" onClick={() => { setMessage(""); setError(""); }} aria-label={isArabic ? "إغلاق" : "Close"}><X size={15} /></button>
        </div>
      )}

      <div className="account-control-grid">
        <section className="account-profile-card">
          <div className="account-card-heading">
            <span><CircleUserRound size={23} /></span>
            <div>
              <p className="eyebrow">{isArabic ? "بيانات الحساب" : "Profile"}</p>
              <h2>{isArabic ? "معلوماتك الأساسية" : "Your details"}</h2>
            </div>
            {!editingProfile && (
              <button type="button" className="account-icon-button" onClick={() => setEditingProfile(true)}>
                <Edit3 size={17} />{isArabic ? "تعديل" : "Edit"}
              </button>
            )}
          </div>

          {editingProfile ? (
            <form className="account-profile-form" onSubmit={saveProfile}>
              <label><span>{isArabic ? "الاسم الكامل" : "Full name"}</span><input dir="auto" value={profileDraft.name} onChange={(event) => setProfileDraft({ ...profileDraft, name: event.target.value })} required minLength={3} /></label>
              <label><span>{isArabic ? "رقم الجوال" : "Mobile number"}</span><input dir="ltr" type="tel" value={profileDraft.phone} onChange={(event) => setProfileDraft({ ...profileDraft, phone: sanitizeSaudiPhoneInput(event.target.value) })} required /></label>
              <div className="account-form-actions">
                <button type="submit" className="primary-button" disabled={busy}><Save size={16} />{isArabic ? "حفظ التغييرات" : "Save changes"}</button>
                <button type="button" className="secondary-button" onClick={() => { setProfileDraft(profile); setEditingProfile(false); }}>{isArabic ? "إلغاء" : "Cancel"}</button>
              </div>
            </form>
          ) : (
            <div className="account-profile-summary">
              <div><small>{isArabic ? "الاسم" : "Name"}</small><strong dir="auto">{profile.name}</strong></div>
              <div><small>{isArabic ? "الجوال" : "Mobile"}</small><strong dir="ltr">{profile.phone || "—"}</strong></div>
              <div className="account-email-row">
                <small>{isArabic ? "البريد الإلكتروني" : "Email"}</small>
                <strong dir="ltr">{profile.email}</strong>
                <span className={profile.emailVerified ? "is-verified" : "is-pending"}>
                  {profile.emailVerified ? <MailCheck size={14} /> : <ShieldCheck size={14} />}
                  {profile.emailVerified ? (isArabic ? "موثّق" : "Verified") : (isArabic ? "بانتظار التوثيق" : "Verification pending")}
                </span>
              </div>
            </div>
          )}
        </section>

        <section className="account-addresses-card">
          <div className="account-card-heading">
            <span><Home size={23} /></span>
            <div>
              <p className="eyebrow">{isArabic ? "عناوين التوصيل" : "Delivery addresses"}</p>
              <h2>{isArabic ? "أماكنك المحفوظة" : "Saved places"}</h2>
            </div>
            <button type="button" className="account-add-button" onClick={() => openAddress({ ...EMPTY_ADDRESS, isDefault: addresses.length === 0 })}>
              <Plus size={17} />{isArabic ? "عنوان جديد" : "Add address"}
            </button>
          </div>

          {addresses.length === 0 ? (
            <button type="button" className="account-address-empty" onClick={() => openAddress({ ...EMPTY_ADDRESS, isDefault: true })}>
              <MapPin size={28} />
              <strong>{isArabic ? "أضف عنوانك الأول" : "Add your first address"}</strong>
              <small>{isArabic ? "سيتم تعبئة بيانات التوصيل تلقائيًا في طلبك القادم." : "Your next checkout will be filled automatically."}</small>
            </button>
          ) : (
            <div className="account-address-list">
              {addresses.map((address) => (
                <article key={address.id} className={`account-address-item${address.isDefault ? " is-default" : ""}`}>
                  <span className="account-address-pin"><MapPin size={19} /></span>
                  <div>
                    <div className="account-address-title">
                      <strong>{address.label}</strong>
                      {address.isDefault && <span><Star size={12} />{isArabic ? "الافتراضي" : "Default"}</span>}
                    </div>
                    <p>{address.city} · {address.district}</p>
                    <small>{address.fullAddress}</small>
                  </div>
                  <div className="account-address-actions">
                    <button type="button" onClick={() => editAddress(address)} aria-label={isArabic ? "تعديل العنوان" : "Edit address"}><Edit3 size={16} /></button>
                    <button type="button" onClick={() => deleteAddress(address)} aria-label={isArabic ? "حذف العنوان" : "Delete address"}><Trash2 size={16} /></button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {draft && (
        <div className="account-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target) setDraft(null); }}>
          <section className="account-address-modal" role="dialog" aria-modal="true" aria-labelledby="address-modal-title">
            <div className="account-modal-header">
              <div><p className="eyebrow">{draft.id ? (isArabic ? "تعديل العنوان" : "Edit address") : (isArabic ? "عنوان جديد" : "New address")}</p><h2 id="address-modal-title">{isArabic ? "بيانات مكان التوصيل" : "Delivery place details"}</h2></div>
              <button type="button" onClick={() => setDraft(null)} aria-label={isArabic ? "إغلاق" : "Close"}><X size={20} /></button>
            </div>
            <form onSubmit={saveAddress} noValidate>
              <div className="form-grid">
                <label data-address-field="label">
                  <span>{isArabic ? "اسم العنوان" : "Address label"}</span>
                  <input value={draft.label} onChange={(event) => updateAddressField("label", event.target.value)} placeholder={isArabic ? "المنزل، العمل..." : "Home, work…"} minLength={2} maxLength={40} aria-invalid={Boolean(addressErrors.label)} aria-describedby={addressErrors.label ? "address-label-error" : undefined} />
                  {addressErrors.label && <small id="address-label-error" className="account-field-error" role="alert">{addressErrors.label}</small>}
                </label>
                <label data-address-field="city">
                  <span>{isArabic ? "المدينة" : "City"}</span>
                  <input value={draft.city} onChange={(event) => updateAddressField("city", event.target.value)} minLength={2} maxLength={100} aria-invalid={Boolean(addressErrors.city)} aria-describedby={addressErrors.city ? "address-city-error" : undefined} />
                  {addressErrors.city && <small id="address-city-error" className="account-field-error" role="alert">{addressErrors.city}</small>}
                </label>
                <label data-address-field="district">
                  <span>{isArabic ? "الحي" : "District"}</span>
                  <input value={draft.district} onChange={(event) => updateAddressField("district", event.target.value)} minLength={2} maxLength={100} aria-invalid={Boolean(addressErrors.district)} aria-describedby={addressErrors.district ? "address-district-error" : undefined} />
                  {addressErrors.district && <small id="address-district-error" className="account-field-error" role="alert">{addressErrors.district}</small>}
                </label>
                <label className="full-field" data-address-field="fullAddress">
                  <span>{isArabic ? "العنوان الكامل" : "Full address"}</span>
                  <textarea rows={3} value={draft.fullAddress} onChange={(event) => updateAddressField("fullAddress", event.target.value)} minLength={5} maxLength={500} aria-invalid={Boolean(addressErrors.fullAddress)} aria-describedby={addressErrors.fullAddress ? "address-full-error" : undefined} />
                  {addressErrors.fullAddress && <small id="address-full-error" className="account-field-error" role="alert">{addressErrors.fullAddress}</small>}
                </label>
                <label className="full-field" data-address-field="notes">
                  <span>{isArabic ? "ملاحظات التوصيل (اختياري)" : "Delivery notes (optional)"}</span>
                  <textarea rows={2} value={draft.notes} onChange={(event) => updateAddressField("notes", event.target.value)} maxLength={500} aria-invalid={Boolean(addressErrors.notes)} aria-describedby={addressErrors.notes ? "address-notes-error" : undefined} />
                  {addressErrors.notes && <small id="address-notes-error" className="account-field-error" role="alert">{addressErrors.notes}</small>}
                </label>
              </div>
              <div className={`account-location-validation${addressErrors.coordinates ? " is-invalid" : ""}`} data-address-field="coordinates">
                <LocationCapture locale={locale} value={draft.coordinates} showMapPreview onChange={(coordinates) => updateAddressField("coordinates", coordinates)} />
                {addressErrors.coordinates && <small className="account-field-error" role="alert">{addressErrors.coordinates}</small>}
              </div>
              <label className="account-default-toggle">
                <input type="checkbox" checked={draft.isDefault} disabled={draft.isDefault && Boolean(draft.id && addresses.find((item) => item.id === draft.id)?.isDefault)} onChange={(event) => setDraft({ ...draft, isDefault: event.target.checked })} />
                <span><Star size={16} /><strong>{isArabic ? "استخدمه كعنوان افتراضي" : "Use as my default address"}</strong><small>{isArabic ? "سيظهر تلقائيًا عند إتمام الطلب." : "It will be selected automatically at checkout."}</small></span>
              </label>
              <div className="account-form-actions">
                <button type="submit" className="primary-button" disabled={busy}><Save size={16} />{busy ? (isArabic ? "جارٍ الحفظ…" : "Saving…") : (isArabic ? "حفظ العنوان" : "Save address")}</button>
                <button type="button" className="secondary-button" onClick={() => setDraft(null)}>{isArabic ? "إلغاء" : "Cancel"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
