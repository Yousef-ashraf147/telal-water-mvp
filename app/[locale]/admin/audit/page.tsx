import type { Metadata } from "next";
import { PendingLink } from "@/app/components/pending-link";
import { redirect } from "next/navigation";
import { getCurrentSession, canManageStaff } from "@/app/lib/authz";
import { withDb } from "@/app/lib/mongo";
import { normalizeLocale } from "@/app/lib/catalog";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const isArabic = normalizeLocale(locale) === "ar";
  return { title: { absolute: isArabic ? "سجل التدقيق | مياه تلال" : "Audit log | Telal Water" } };
}

export default async function AuditPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: localeParam } = await params;
  const locale = normalizeLocale(localeParam);
  const isArabic = locale === "ar";

  const user = await getCurrentSession();
  if (!user) redirect(`/${locale}/login`);
  if (!canManageStaff(user)) redirect(`/${locale}`);

  const rows = await withDb((db) =>
    db.collection("audit_logs").find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(100).toArray(),
  );

  const fmt = (d: unknown) =>
    new Intl.DateTimeFormat(isArabic ? "ar" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Riyadh" })
      .format(d instanceof Date ? d : new Date(String(d)));

  return (
    <section className="staff-page">
      <div className="staff-header">
        <div>
          <p className="eyebrow">{isArabic ? "الإدارة" : "Admin"}</p>
          <h1>{isArabic ? "سجل التدقيق" : "Audit log"}</h1>
          <p>{isArabic ? "سجل غير قابل للتعديل لكل إجراء إداري." : "Append-only record of every staff action."}</p>
        </div>
        <PendingLink className="secondary-button" href={`/${locale}/admin`}>{isArabic ? "رجوع" : "Back"}</PendingLink>
      </div>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>{isArabic ? "الوقت" : "When"}</th>
              <th>{isArabic ? "المنفّذ" : "Actor"}</th>
              <th>{isArabic ? "الإجراء" : "Action"}</th>
              <th>{isArabic ? "العنصر" : "Entity"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td className="empty-state-row" colSpan={4}>{isArabic ? "لا توجد سجلات بعد." : "Nothing recorded yet."}</td></tr>
            ) : rows.map((r, i) => (
              <tr key={i}>
                <td>{fmt(r.createdAt)}</td>
                <td dir="ltr">{String(r.actorEmail ?? "")}</td>
                <td><span className="status-pill">{String(r.action ?? "")}</span></td>
                <td dir="ltr">{String(r.entityType ?? "")}/{String(r.entityId ?? "")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
