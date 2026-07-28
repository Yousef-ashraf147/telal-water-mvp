import type { Metadata } from "next";
import { PendingLink } from "@/app/components/pending-link";
import { redirect } from "next/navigation";
import { getCurrentSession, canManageStaff } from "@/app/lib/authz";
import { withDb } from "@/app/lib/mongo";
import { normalizeLocale } from "@/app/lib/catalog";
import { StaffRowControls, type StaffRow } from "@/app/components/staff-admin";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const isArabic = normalizeLocale(locale) === "ar";
  return { title: { absolute: isArabic ? "الموظفون | مياه تلال" : "Staff | Telal Water" } };
}

export default async function StaffPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: localeParam } = await params;
  const locale = normalizeLocale(localeParam);
  const isArabic = locale === "ar";

  const user = await getCurrentSession();
  if (!user) redirect(`/${locale}/login`);
  if (!canManageStaff(user)) redirect(`/${locale}`);

  const docs = await withDb((db) =>
    db.collection("users")
      .find({}, { projection: { name: 1, email: 1, role: 1, status: 1 } })
      .sort({ role: 1, email: 1 })
      .limit(200)
      .toArray(),
  );

  const rows: StaffRow[] = docs.map((d) => ({
    id: String(d._id),
    name: String(d.name ?? ""),
    email: String(d.email ?? ""),
    role: (d.role ?? "CUSTOMER") as StaffRow["role"],
    status: (d.status ?? "ACTIVE") as StaffRow["status"],
  }));

  return (
    <section className="staff-page">
      <div className="staff-header">
        <div>
          <p className="eyebrow">{isArabic ? "الإدارة" : "Admin"}</p>
          <h1>{isArabic ? "المستخدمون والصلاحيات" : "Users and roles"}</h1>
          <p>{isArabic ? "تغيير الدور أو التعطيل يُنهي جلسات المستخدم فورًا." : "Changing a role or disabling an account revokes that user's sessions immediately."}</p>
        </div>
        <PendingLink className="secondary-button" href={`/${locale}/admin`}>{isArabic ? "رجوع" : "Back"}</PendingLink>
      </div>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>{isArabic ? "الاسم" : "Name"}</th>
              <th>{isArabic ? "البريد" : "Email"}</th>
              <th>{isArabic ? "الصلاحيات" : "Permissions"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td className="empty-state-row" colSpan={3}>{isArabic ? "لا يوجد مستخدمون." : "No users yet."}</td></tr>
            ) : rows.map((r) => (
              <tr key={r.id}>
                <td>{r.name || "—"}</td>
                <td dir="ltr">{r.email}</td>
                <td><StaffRowControls row={r} locale={locale} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
