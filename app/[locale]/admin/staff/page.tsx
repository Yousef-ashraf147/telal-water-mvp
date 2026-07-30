import type { Metadata } from "next";
import { ShieldCheck, UserCheck, UserRoundCog, UsersRound } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentSession, canManageStaff } from "@/app/lib/authz";
import { withDb } from "@/app/lib/mongo";
import { normalizeLocale } from "@/app/lib/catalog";
import { StaffRowControls, type StaffRow } from "@/app/components/staff-admin";
import {
  DashboardPanel,
  DashboardShell,
  DashboardStat,
  StatusBadge,
} from "@/app/components/dashboard-ui";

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
  const activeCount = rows.filter((row) => row.status === "ACTIVE").length;
  const adminCount = rows.filter((row) => row.role === "ADMIN").length;
  const salesCount = rows.filter((row) => row.role === "SALES").length;

  return (
    <DashboardShell
      locale={locale}
      active="staff"
      isAdmin
      title={isArabic ? "المستخدمون والصلاحيات" : "Users and access"}
      description={isArabic ? "تحكم واضح في أدوار الفريق وحالة كل حساب." : "Clear control over team roles and every account's access state."}
      userName={user.name}
    >
      <div className="dashboard-stat-grid dashboard-stat-grid-three">
        <DashboardStat
          label={isArabic ? "الحسابات النشطة" : "Active accounts"}
          value={activeCount}
          hint={isArabic ? `من ${rows.length} حساب` : `of ${rows.length} accounts`}
          icon={<UserCheck size={21} />}
          tone="green"
        />
        <DashboardStat
          label={isArabic ? "مديرو النظام" : "Administrators"}
          value={adminCount}
          hint={isArabic ? "صلاحيات كاملة" : "Full access"}
          icon={<ShieldCheck size={21} />}
          tone="violet"
        />
        <DashboardStat
          label={isArabic ? "فريق المبيعات" : "Sales team"}
          value={salesCount}
          hint={isArabic ? "وصول إلى الطلبات" : "Order access"}
          icon={<UserRoundCog size={21} />}
          tone="blue"
        />
      </div>

      <DashboardPanel
        title={isArabic ? "دليل المستخدمين" : "User directory"}
        description={isArabic ? "تغيير الدور أو تعطيل الحساب ينهي جلسات المستخدم فورًا لحماية المتجر." : "Role changes and account disabling revoke that user's sessions immediately."}
        actions={<span className="dashboard-count"><UsersRound size={15} /> {rows.length}</span>}
        className="dashboard-table-panel"
      >
        <div className="data-table-wrap">
          <table className="data-table dashboard-table">
          <thead>
            <tr>
              <th>{isArabic ? "المستخدم" : "User"}</th>
              <th>{isArabic ? "الحالة الحالية" : "Current state"}</th>
              <th>{isArabic ? "الصلاحيات" : "Permissions"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td className="empty-state-row" colSpan={3}>{isArabic ? "لا يوجد مستخدمون." : "No users yet."}</td></tr>
            ) : rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <div className="dashboard-user-cell">
                    <span>{(r.name || r.email).trim().charAt(0).toUpperCase()}</span>
                    <div>
                      <strong>{r.name || "—"}</strong>
                      <small dir="ltr">{r.email}</small>
                    </div>
                  </div>
                </td>
                <td>
                  <div className="dashboard-state-stack">
                    <StatusBadge tone={r.status === "ACTIVE" ? "success" : "danger"}>
                      {r.status === "ACTIVE" ? (isArabic ? "نشط" : "Active") : (isArabic ? "معطّل" : "Disabled")}
                    </StatusBadge>
                    <small>{r.role === "ADMIN" ? (isArabic ? "إدارة" : "Admin") : r.role === "SALES" ? (isArabic ? "مبيعات" : "Sales") : (isArabic ? "عميل" : "Customer")}</small>
                  </div>
                </td>
                <td><StaffRowControls row={r} locale={locale} /></td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
      </DashboardPanel>
    </DashboardShell>
  );
}
