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

const EMPTY_ADDRESS: AddressDraft = {
  label: "",
  city: "",
  district: "",
  fullAddress: "",
  notes: "",
  coordinates: null,
  isDefault: false,
};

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
    if (!response.ok || !result.profile) return setError(result.error ?? (isArabic ? "تعذر حفظ البيانات." : "Could not save your profile."));
    setProfile({ ...profile, ...result.profile });
    setProfileDraft({ ...profile, ...result.profile });
    setEditingProfile(false);
    setMessage(isArabic ? "تم تحديث بيانات حسابك." : "Your profile has been updated.");
  }

  function editAddress(address: SavedAddressDto) {
    setDraft({
      id: address.id,
      label: address.label,
      city: address.city,
      district: address.district,
      fullAddress: address.fullAddress,
      notes: address.notes ?? "",
      coordinates: address.coordinates,
      isDefault: address.isDefault,
    });
    setError("");
  }

  async function saveAddress(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setError("");
    if (!draft.coordinates) {
      return setError(isArabic ? "ثبّت موقع التوصيل قبل الحفظ." : "Capture the delivery location before saving.");
    }
    setBusy(true);
    const response = await fetch(
      draft.id ? `/api/account/addresses/${encodeURIComponent(draft.id)}` : "/api/account/addresses",
      {
        method: draft.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", "Accept-Language": locale },
        body: JSON.stringify({ ...draft, id: undefined }),
      },
    );
    const result = await response.json().catch(() => ({})) as { address?: SavedAddressDto; error?: string };
    setBusy(false);
    if (!response.ok || !result.address) return setError(result.error ?? (isArabic ? "تعذر حفظ العنوان." : "Could not save the address."));
    setAddresses((current) => {
      const next = draft.id
        ? current.map((address) => address.id === result.address!.id ? result.address! : address)
        : [result.address!, ...current];
      return result.address!.isDefault
        ? next.map((address) => ({ ...address, isDefault: address.id === result.address!.id }))
        : next;
    });
    setDraft(null);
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
    if (!response.ok) return setError(result.error ?? (isArabic ? "تعذر حذف العنوان." : "Could not delete the address."));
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
              <label><span>{isArabic ? "الاسم الكامل" : "Full name"}</span><input value={profileDraft.name} onChange={(event) => setProfileDraft({ ...profileDraft, name: event.target.value })} required minLength={3} /></label>
              <label><span>{isArabic ? "رقم الجوال" : "Mobile number"}</span><input dir="ltr" type="tel" value={profileDraft.phone} onChange={(event) => setProfileDraft({ ...profileDraft, phone: sanitizeSaudiPhoneInput(event.target.value) })} required /></label>
              <div className="account-form-actions">
                <button type="submit" className="primary-button" disabled={busy}><Save size={16} />{isArabic ? "حفظ التغييرات" : "Save changes"}</button>
                <button type="button" className="secondary-button" onClick={() => { setProfileDraft(profile); setEditingProfile(false); }}>{isArabic ? "إلغاء" : "Cancel"}</button>
              </div>
            </form>
          ) : (
            <div className="account-profile-summary">
              <div><small>{isArabic ? "الاسم" : "Name"}</small><strong>{profile.name}</strong></div>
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
            <button type="button" className="account-add-button" onClick={() => { setDraft({ ...EMPTY_ADDRESS, isDefault: addresses.length === 0 }); setError(""); }}>
              <Plus size={17} />{isArabic ? "عنوان جديد" : "Add address"}
            </button>
          </div>

          {addresses.length === 0 ? (
            <button type="button" className="account-address-empty" onClick={() => setDraft({ ...EMPTY_ADDRESS, isDefault: true })}>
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
            <form onSubmit={saveAddress}>
              <div className="form-grid">
                <label><span>{isArabic ? "اسم العنوان" : "Address label"}</span><input value={draft.label} onChange={(event) => setDraft({ ...draft, label: event.target.value })} placeholder={isArabic ? "المنزل، العمل..." : "Home, work…"} required /></label>
                <label><span>{isArabic ? "المدينة" : "City"}</span><input value={draft.city} onChange={(event) => setDraft({ ...draft, city: event.target.value })} required /></label>
                <label><span>{isArabic ? "الحي" : "District"}</span><input value={draft.district} onChange={(event) => setDraft({ ...draft, district: event.target.value })} required /></label>
                <label className="full-field"><span>{isArabic ? "العنوان الكامل" : "Full address"}</span><textarea rows={3} value={draft.fullAddress} onChange={(event) => setDraft({ ...draft, fullAddress: event.target.value })} required /></label>
                <label className="full-field"><span>{isArabic ? "ملاحظات التوصيل (اختياري)" : "Delivery notes (optional)"}</span><textarea rows={2} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></label>
              </div>
              <LocationCapture locale={locale} value={draft.coordinates} onChange={(coordinates) => setDraft({ ...draft, coordinates })} />
              <label className="account-default-toggle">
                <input type="checkbox" checked={draft.isDefault} disabled={draft.isDefault && Boolean(draft.id && addresses.find((item) => item.id === draft.id)?.isDefault)} onChange={(event) => setDraft({ ...draft, isDefault: event.target.checked })} />
                <span><Star size={16} /><strong>{isArabic ? "استخدمه كعنوان افتراضي" : "Use as my default address"}</strong><small>{isArabic ? "سيظهر تلقائيًا عند إتمام الطلب." : "It will be selected automatically at checkout."}</small></span>
              </label>
              <div className="account-form-actions">
                <button type="submit" className="primary-button" disabled={busy || !draft.coordinates}><Save size={16} />{busy ? (isArabic ? "جارٍ الحفظ…" : "Saving…") : (isArabic ? "حفظ العنوان" : "Save address")}</button>
                <button type="button" className="secondary-button" onClick={() => setDraft(null)}>{isArabic ? "إلغاء" : "Cancel"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
