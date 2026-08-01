"use client";

import { useState } from "react";
import Link from "next/link";
import { Boxes, Globe2, ImageIcon, Plus, Save, Trash2, Upload } from "lucide-react";
import { SAR_SYMBOL, type Locale } from "@/app/lib/catalog";
import { DashboardPanel, DashboardShell, StatusBadge } from "@/app/components/dashboard-ui";
import { startNavigationFeedback } from "@/app/components/navigation-feedback";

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
    prices: `أسعار الكرتون (${SAR_SYMBOL})`, home: "منازل", mosque: "مساجد", restaurant: "مطاعم", hotel: "فنادق",
    addVariant: "أضف حجمًا", remove: "حذف", save: "حفظ", saving: "جارٍ الحفظ…",
    saved: "تم الحفظ.", back: "رجوع", published: "منشور",
    hintHalalas: `أدخل السعر بالريال السعودي (${SAR_SYMBOL}). يحفظ النظام القيمة بالهللة تلقائيًا.`,
    upload: "رفع صورة", uploading: "جارٍ الرفع…", uploadFailed: "تعذر رفع الصورة.",
  },
  en: {
    newTitle: "New product", editTitle: "Edit product",
    slug: "Slug", brand: "Brand", nameAr: "Name (Arabic)", nameEn: "Name (English)",
    taglineAr: "Tagline (Arabic)", taglineEn: "Tagline (English)",
    descAr: "Description (Arabic)", descEn: "Description (English)",
    variants: "Variants", sku: "SKU", size: "Size (ml)", perCase: "Bottles/case",
    bottleImg: "Bottle image", caseImg: "Case image",
    prices: `Case prices (${SAR_SYMBOL})`, home: "Homes", mosque: "Mosques", restaurant: "Restaurants", hotel: "Hotels",
    addVariant: "Add a variant", remove: "Remove", save: "Save", saving: "Saving…",
    saved: "Saved.", back: "Back", published: "Published",
    hintHalalas: `Enter prices in Saudi riyals (${SAR_SYMBOL}). The system stores the precise halala value automatically.`,
    upload: "Upload image", uploading: "Uploading…", uploadFailed: "Image upload failed.",
  },
} as const;

function MediaField({
  label,
  value,
  locale,
  onChange,
}: {
  label: string;
  value: string;
  locale: Locale;
  onChange: (value: string) => void;
}) {
  const t = COPY[locale];
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    const body = new FormData();
    body.set("file", file);
    const response = await fetch("/api/admin/media", { method: "POST", body });
    const result = (await response.json().catch(() => ({}))) as {
      url?: string;
      error?: string;
    };
    setUploading(false);
    if (!response.ok || !result.url) {
      setUploadError(result.error ?? t.uploadFailed);
      return;
    }
    onChange(result.url);
  }

  return (
    <div className="media-upload-field media-field-card">
      <div className="media-preview">
        {value
          ? (
            // The preview may be a freshly uploaded R2 path or an admin-entered URL.
            // A plain image keeps previewing independent from the production optimizer.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" />
          )
          : <ImageIcon size={28} aria-hidden="true" />}
      </div>
      <div className="media-field-controls">
        <label>
          <span>{label}</span>
          <input value={value} dir="ltr" onChange={(event) => onChange(event.target.value)} placeholder="/media/uploads/…" />
        </label>
        <label className="small-button media-upload-button">
          <Upload size={14} />
          {uploading ? t.uploading : t.upload}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            disabled={uploading}
            onChange={(event) => upload(event.target.files?.[0])}
          />
        </label>
      </div>
      {uploadError && <small className="form-error">{uploadError}</small>}
    </div>
  );
}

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
      const productPath = `/${locale}/admin/products/${form.slug}`;
      startNavigationFeedback(productPath);
      window.location.assign(productPath);
      return;
    }
    // Keep the version in sync or the next save would 409 against our own write.
    setForm((f) => ({ ...f, version: data.version ?? f.version + 1 }));
    setMessage(t.saved);
  }

  const field = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    options: { dir?: "ltr"; multiline?: boolean; full?: boolean; required?: boolean } = {},
  ) => (
    <label className={options.full ? "dashboard-field-full" : undefined}>
      <span>{label}</span>
      {options.multiline ? (
        <textarea
          value={value}
          dir={options.dir}
          rows={4}
          required={options.required}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          value={value}
          dir={options.dir}
          required={options.required}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </label>
  );

  return (
    <form className="dashboard-editor-form" onSubmit={save}>
      <DashboardShell
        locale={locale}
        active="products"
        isAdmin
        title={mode === "create" ? t.newTitle : t.editTitle}
        description={locale === "ar" ? "حدّث المحتوى والأحجام والأسعار والصور من نموذج واحد منظم." : "Manage content, variants, prices and images in one structured form."}
        userName={mode === "edit" ? `${form.slug} · v${form.version}` : isAdminLabel(locale)}
        actions={(
          <>
            <Link className="dashboard-secondary-action" href={`/${locale}/admin/products`}>{t.back}</Link>
            <button className="dashboard-primary-action" type="submit" disabled={busy}>
              <Save size={16} /> {busy ? t.saving : t.save}
            </button>
          </>
        )}
      >
        {error && <p className="dashboard-alert is-error" role="alert">{error}</p>}
        {message && <p className="dashboard-alert is-success" role="status">{message}</p>}

        <DashboardPanel
          title={locale === "ar" ? "معلومات المنتج" : "Product information"}
          description={locale === "ar" ? "المحتوى الذي يراه العميل في نسختي الموقع." : "Customer-facing content for both site languages."}
          actions={mode === "edit" ? <StatusBadge tone={form.active ? "success" : "warning"}>{form.active ? t.published : locale === "ar" ? "مسودة" : "Draft"}</StatusBadge> : undefined}
          className="product-editor-panel"
        >
          <div className="editor-section-label"><Globe2 size={17} />{locale === "ar" ? "الهوية والمحتوى" : "Identity and content"}</div>
          <div className="form-grid product-editor-grid">
            {mode === "create" && field(t.slug, form.slug, (value) => setForm((current) => ({ ...current, slug: value.toLowerCase().replace(/\s+/g, "-") })), { dir: "ltr", required: true })}
            {mode === "create" && (
              <label>
                <span>{t.brand}</span>
                <select required value={form.brandSlug} onChange={(event) => setForm((current) => ({ ...current, brandSlug: event.target.value }))}>
                  {brands.map((brand) => <option key={brand.slug} value={brand.slug}>{brand.name}</option>)}
                </select>
              </label>
            )}
            {field(t.nameAr, form.name.ar, (value) => setForm((current) => ({ ...current, name: { ...current.name, ar: value } })), { required: true })}
            {field(t.nameEn, form.name.en, (value) => setForm((current) => ({ ...current, name: { ...current.name, en: value } })), { dir: "ltr", required: true })}
            {field(t.taglineAr, form.tagline.ar, (value) => setForm((current) => ({ ...current, tagline: { ...current.tagline, ar: value } })))}
            {field(t.taglineEn, form.tagline.en, (value) => setForm((current) => ({ ...current, tagline: { ...current.tagline, en: value } })), { dir: "ltr" })}
            {field(t.descAr, form.description.ar, (value) => setForm((current) => ({ ...current, description: { ...current.description, ar: value } })), { multiline: true, full: true })}
            {field(t.descEn, form.description.en, (value) => setForm((current) => ({ ...current, description: { ...current.description, en: value } })), { dir: "ltr", multiline: true, full: true })}
          </div>
          {mode === "create" && (
            <label className="editor-publish-toggle">
              <input type="checkbox" checked={form.active} onChange={(event) => setForm((current) => ({ ...current, active: event.target.checked }))} />
              <span>
                <strong>{locale === "ar" ? "نشر المنتج مباشرة" : "Publish immediately"}</strong>
                <small>{locale === "ar" ? "اتركه غير محدد لحفظ المنتج كمسودة." : "Leave unchecked to save it as a draft."}</small>
              </span>
            </label>
          )}
        </DashboardPanel>

        <DashboardPanel
          title={t.variants}
          description={t.hintHalalas}
          actions={(
            <button
              type="button"
              className="dashboard-secondary-action"
              onClick={() => setForm((current) => ({ ...current, variants: [...current.variants, emptyVariant()] }))}
            >
              <Plus size={15} /> {t.addVariant}
            </button>
          )}
          className="product-editor-panel"
        >
          <div className="variant-editor-list">
            {form.variants.map((variant, index) => (
              <section key={index} className="variant-editor-card">
                <header>
                  <div>
                    <span><Boxes size={18} /></span>
                    <div>
                      <small>{locale === "ar" ? "الحجم" : "Variant"} {index + 1}</small>
                      <strong>{variant.sizeMl} {locale === "ar" ? "مل" : "ml"} · {variant.bottlesPerCase} {locale === "ar" ? "قارورة" : "bottles"}</strong>
                    </div>
                  </div>
                  {form.variants.length > 1 && (
                    <button
                      type="button"
                      className="dashboard-icon-button danger"
                      aria-label={t.remove}
                      title={t.remove}
                      onClick={() => setForm((current) => ({ ...current, variants: current.variants.filter((_, variantIndex) => variantIndex !== index) }))}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </header>

                <div className="variant-core-grid">
                  {field(t.sku, variant.sku, (value) => patchVariant(index, { sku: value.toUpperCase() }), { dir: "ltr", required: true })}
                  <label>
                    <span>{t.size}</span>
                    <input type="number" min={50} required value={variant.sizeMl} onChange={(event) => patchVariant(index, { sizeMl: Number(event.target.value) })} />
                  </label>
                  <label>
                    <span>{t.perCase}</span>
                    <input type="number" min={1} required value={variant.bottlesPerCase} onChange={(event) => patchVariant(index, { bottlesPerCase: Number(event.target.value) })} />
                  </label>
                </div>

                <div className="variant-media-grid">
                  <MediaField label={t.bottleImg} value={variant.bottleImageUrl} locale={locale} onChange={(value) => patchVariant(index, { bottleImageUrl: value })} />
                  <MediaField label={t.caseImg} value={variant.caseImageUrl} locale={locale} onChange={(value) => patchVariant(index, { caseImageUrl: value })} />
                </div>

                <div className="variant-pricing">
                  <div className="editor-section-label">{t.prices}</div>
                  <div className="variant-price-grid">
                    {CATEGORIES.map((code) => (
                      <label key={code}>
                        <span>{t[code]}</span>
                        <div className="price-input">
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            required
                            dir="ltr"
                            value={(variant.prices[code] ?? 0) / 100}
                            onChange={(event) => patchVariant(index, { prices: { ...variant.prices, [code]: Math.round(Number(event.target.value) * 100) } })}
                          />
                          <span>{SAR_SYMBOL}</span>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              </section>
            ))}
          </div>
        </DashboardPanel>

        <div className="editor-submit-bar">
          <div>
            <strong>{locale === "ar" ? "جاهز للحفظ؟" : "Ready to save?"}</strong>
            <small>{locale === "ar" ? "تحقق من الأسعار والصور قبل المتابعة." : "Review prices and images before continuing."}</small>
          </div>
          <button className="dashboard-primary-action" type="submit" disabled={busy}>
            <Save size={16} /> {busy ? t.saving : t.save}
          </button>
        </div>
      </DashboardShell>
    </form>
  );
}

function isAdminLabel(locale: Locale) {
  return locale === "ar" ? "الإدارة" : "Admin";
}
