"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, Save, Trash2 } from "lucide-react";
import type { Locale } from "@/app/lib/catalog";

export type EditorVariant = {
  sku: string;
  sizeMl: number;
  bottlesPerCase: number;
  bottleImageUrl: string;
  caseImageUrl: string;
  prices: Record<string, number>; // halalas, keyed by category code
};

export type EditorProduct = {
  slug: string;
  brandSlug: string;
  version: number;
  name: { ar: string; en: string };
  tagline: { ar: string; en: string };
  description: { ar: string; en: string };
  active: boolean;
  variants: EditorVariant[];
};

const CATEGORIES = ["home", "mosque", "restaurant", "hotel"] as const;

const COPY = {
  ar: {
    newTitle: "منتج جديد", editTitle: "تعديل المنتج",
    slug: "المعرّف (بالإنجليزية)", brand: "العلامة", nameAr: "الاسم بالعربية", nameEn: "الاسم بالإنجليزية",
    taglineAr: "الوصف المختصر بالعربية", taglineEn: "الوصف المختصر بالإنجليزية",
    descAr: "الوصف بالعربية", descEn: "الوصف بالإنجليزية",
    variants: "الأحجام", sku: "رمز المنتج", size: "الحجم (مل)", perCase: "قارورة/كرتون",
    bottleImg: "صورة القارورة", caseImg: "صورة الكرتون",
    prices: "الأسعار (بالهللة)", home: "منازل", mosque: "مساجد", restaurant: "مطاعم", hotel: "فنادق",
    addVariant: "أضف حجمًا", remove: "حذف", save: "حفظ", saving: "جارٍ الحفظ…",
    saved: "تم الحفظ.", back: "رجوع", published: "منشور",
    hintHalalas: "١١ ر.س = ١١٠٠ هللة. أرقام صحيحة فقط.",
  },
  en: {
    newTitle: "New product", editTitle: "Edit product",
    slug: "Slug", brand: "Brand", nameAr: "Name (Arabic)", nameEn: "Name (English)",
    taglineAr: "Tagline (Arabic)", taglineEn: "Tagline (English)",
    descAr: "Description (Arabic)", descEn: "Description (English)",
    variants: "Variants", sku: "SKU", size: "Size (ml)", perCase: "Bottles/case",
    bottleImg: "Bottle image", caseImg: "Case image",
    prices: "Prices (halalas)", home: "Homes", mosque: "Mosques", restaurant: "Restaurants", hotel: "Hotels",
    addVariant: "Add a variant", remove: "Remove", save: "Save", saving: "Saving…",
    saved: "Saved.", back: "Back", published: "Published",
    hintHalalas: "SAR 11 = 1100 halalas. Whole numbers only.",
  },
} as const;

const emptyVariant = (): EditorVariant => ({
  sku: "", sizeMl: 330, bottlesPerCase: 40,
  bottleImageUrl: "", caseImageUrl: "",
  prices: { home: 1100, mosque: 1000, restaurant: 1000, hotel: 1000 },
});

export function ProductEditor({
  locale, mode, brands, initial,
}: {
  locale: Locale;
  mode: "create" | "edit";
  brands: { slug: string; name: string }[];
  initial?: EditorProduct;
}) {
  const t = COPY[locale];
  const [form, setForm] = useState<EditorProduct>(
    initial ?? {
      slug: "", brandSlug: brands[0]?.slug ?? "", version: 0,
      name: { ar: "", en: "" }, tagline: { ar: "", en: "" }, description: { ar: "", en: "" },
      active: false, variants: [emptyVariant()],
    },
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const patchVariant = (i: number, next: Partial<EditorVariant>) =>
    setForm((f) => ({ ...f, variants: f.variants.map((v, j) => (j === i ? { ...v, ...next } : v)) }));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);

    const payload =
      mode === "create"
        ? {
            slug: form.slug, brandSlug: form.brandSlug, name: form.name,
            tagline: form.tagline, description: form.description, active: form.active,
            variants: form.variants.map((v) => ({ ...v, caseImageUrl: v.caseImageUrl || null })),
          }
        : {
            slug: form.slug, version: form.version, name: form.name,
            tagline: form.tagline, description: form.description,
            variants: form.variants.map((v) => ({ ...v, caseImageUrl: v.caseImageUrl || null })),
          };

    const res = await fetch("/api/admin/products", {
      method: mode === "create" ? "POST" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; version?: number };
    setBusy(false);

    // Surface the server's message verbatim: "SKU already exists on rode" is actionable,
    // "save failed" is not.
    if (!res.ok) return setError(data.error ?? `Save failed (${res.status})`);

    if (mode === "create") {
      window.location.assign(`/${locale}/admin/products/${form.slug}`);
      return;
    }
    // Keep the version in sync or the next save would 409 against our own write.
    setForm((f) => ({ ...f, version: data.version ?? f.version + 1 }));
    setMessage(t.saved);
  }

  const field = (label: string, value: string, onChange: (v: string) => void, dir?: "ltr") => (
    <label>
      <span>{label}</span>
      <input value={value} dir={dir} onChange={(e) => onChange(e.target.value)} />
    </label>
  );

  return (
    <form className="staff-page" onSubmit={save}>
      <div className="staff-header">
        <div>
          <p className="eyebrow">{isAdminLabel(locale)}</p>
          <h1>{mode === "create" ? t.newTitle : t.editTitle}</h1>
          {mode === "edit" && <p dir="ltr">{form.slug} · v{form.version}{form.active ? ` · ${t.published}` : ""}</p>}
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <Link className="secondary-button" href={`/${locale}/admin`}>{t.back}</Link>
          <button className="primary-button" type="submit" disabled={busy}>
            <Save size={16} /> {busy ? t.saving : t.save}
          </button>
        </div>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="form-notice" role="status">{message}</p>}

      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="form-grid">
          {mode === "create" && field(t.slug, form.slug, (v) => setForm((f) => ({ ...f, slug: v })), "ltr")}
          {mode === "create" && (
            <label>
              <span>{t.brand}</span>
              <select value={form.brandSlug} onChange={(e) => setForm((f) => ({ ...f, brandSlug: e.target.value }))}>
                {brands.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
              </select>
            </label>
          )}
          {field(t.nameAr, form.name.ar, (v) => setForm((f) => ({ ...f, name: { ...f.name, ar: v } })))}
          {field(t.nameEn, form.name.en, (v) => setForm((f) => ({ ...f, name: { ...f.name, en: v } })), "ltr")}
          {field(t.taglineAr, form.tagline.ar, (v) => setForm((f) => ({ ...f, tagline: { ...f.tagline, ar: v } })))}
          {field(t.taglineEn, form.tagline.en, (v) => setForm((f) => ({ ...f, tagline: { ...f.tagline, en: v } })), "ltr")}
          {field(t.descAr, form.description.ar, (v) => setForm((f) => ({ ...f, description: { ...f.description, ar: v } })))}
          {field(t.descEn, form.description.en, (v) => setForm((f) => ({ ...f, description: { ...f.description, en: v } })), "ltr")}
        </div>
      </div>

      <div className="panel">
        <h2>{t.variants}</h2>
        <p>{t.hintHalalas}</p>
        {form.variants.map((v, i) => (
          <div key={i} className="variant-row">
            <div className="form-grid">
              {field(t.sku, v.sku, (x) => patchVariant(i, { sku: x.toUpperCase() }), "ltr")}
              <label>
                <span>{t.size}</span>
                <input type="number" min={50} value={v.sizeMl} onChange={(e) => patchVariant(i, { sizeMl: Number(e.target.value) })} />
              </label>
              <label>
                <span>{t.perCase}</span>
                <input type="number" min={1} value={v.bottlesPerCase} onChange={(e) => patchVariant(i, { bottlesPerCase: Number(e.target.value) })} />
              </label>
              {field(t.bottleImg, v.bottleImageUrl, (x) => patchVariant(i, { bottleImageUrl: x }), "ltr")}
              {field(t.caseImg, v.caseImageUrl, (x) => patchVariant(i, { caseImageUrl: x }), "ltr")}
            </div>
            <div className="form-grid" style={{ marginTop: 10 }}>
              {CATEGORIES.map((code) => (
                <label key={code}>
                  <span>{t[code]}</span>
                  <input
                    type="number" min={0} dir="ltr" value={v.prices[code] ?? 0}
                    onChange={(e) => patchVariant(i, { prices: { ...v.prices, [code]: Number(e.target.value) } })}
                  />
                </label>
              ))}
            </div>
            {form.variants.length > 1 && (
              <button
                type="button" className="small-button danger" style={{ marginTop: 10 }}
                onClick={() => setForm((f) => ({ ...f, variants: f.variants.filter((_, j) => j !== i) }))}
              >
                <Trash2 size={14} /> {t.remove}
              </button>
            )}
          </div>
        ))}
        <button
          type="button" className="small-button" style={{ marginTop: 12 }}
          onClick={() => setForm((f) => ({ ...f, variants: [...f.variants, emptyVariant()] }))}
        >
          <Plus size={14} /> {t.addVariant}
        </button>
      </div>
    </form>
  );
}

function isAdminLabel(locale: Locale) {
  return locale === "ar" ? "الإدارة" : "Admin";
}
