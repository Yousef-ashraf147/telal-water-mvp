"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Locale } from "@/app/lib/catalog";

export type StaffRow = {
  id: string;
  name: string;
  email: string;
  role: "CUSTOMER" | "SALES" | "ADMIN";
  status: "ACTIVE" | "DISABLED";
};

const COPY = {
  ar: { role: "الدور", status: "الحالة", save: "حفظ", saving: "جارٍ…", active: "نشط", disabled: "معطّل",
        customer: "عميل", sales: "مبيعات", admin: "إدارة", revoked: "تم إنهاء الجلسات", failed: "تعذّر الحفظ" },
  en: { role: "Role", status: "Status", save: "Save", saving: "Saving…", active: "Active", disabled: "Disabled",
        customer: "Customer", sales: "Sales", admin: "Admin", revoked: "Sessions revoked", failed: "Could not save" },
} as const;

export function StaffRowControls({ row, locale }: { row: StaffRow; locale: Locale }) {
  const t = COPY[locale];
  const router = useRouter();
  const [role, setRole] = useState(row.role);
  const [status, setStatus] = useState(row.status);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dirty = role !== row.role || status !== row.status;

  async function save() {
    setMessage(null);
    const res = await fetch("/api/admin/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: row.id, role, status }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; sessionsRevoked?: number };
    if (!res.ok) {
      // Surface the server's reason verbatim — "last active admin" is actionable, "failed" is not.
      setMessage(data.error ?? t.failed);
      setRole(row.role);
      setStatus(row.status);
      return;
    }
    setMessage(`${t.revoked}: ${data.sessionsRevoked ?? 0}`);
    start(() => router.refresh());
  }

  return (
    <div className="inline-form">
      <select value={role} onChange={(e) => setRole(e.target.value as StaffRow["role"])} aria-label={t.role}>
        <option value="CUSTOMER">{t.customer}</option>
        <option value="SALES">{t.sales}</option>
        <option value="ADMIN">{t.admin}</option>
      </select>
      <select value={status} onChange={(e) => setStatus(e.target.value as StaffRow["status"])} aria-label={t.status}>
        <option value="ACTIVE">{t.active}</option>
        <option value="DISABLED">{t.disabled}</option>
      </select>
      <button type="button" className="small-button" disabled={!dirty || pending} onClick={save}>
        {pending ? t.saving : t.save}
      </button>
      {message && <span className="tone-muted" role="status">{message}</span>}
    </div>
  );
}

export function ProductStateControls({
  slug, version, active, archived, locale,
}: { slug: string; version: number; active: boolean; archived: boolean; locale: Locale }) {
  const isArabic = locale === "ar";
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();

  async function patch(payload: Record<string, unknown>) {
    setMessage(null);
    const res = await fetch("/api/admin/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, version, ...payload }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return setMessage(data.error ?? (isArabic ? "تعذّر الحفظ" : "Could not save"));
    start(() => router.refresh());
  }

  return (
    <div className="inline-form">
      <button type="button" className="small-button" disabled={pending} onClick={() => patch({ active: !active })}>
        {active ? (isArabic ? "إلغاء النشر" : "Unpublish") : isArabic ? "نشر" : "Publish"}
      </button>
      <button type="button" className="small-button danger" disabled={pending} onClick={() => patch({ archived: !archived })}>
        {archived ? (isArabic ? "استعادة" : "Restore") : isArabic ? "أرشفة" : "Archive"}
      </button>
      {message && <span className="tone-muted" role="alert">{message}</span>}
    </div>
  );
}
