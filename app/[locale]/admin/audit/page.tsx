import type { Metadata } from "next";
import { Activity, FileClock, ShieldCheck, UsersRound } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentSession, canManageStaff } from "@/app/lib/authz";
import { withDb } from "@/app/lib/mongo";
import { normalizeLocale } from "@/app/lib/catalog";
import {
  DashboardPanel,
  DashboardShell,
  DashboardStat,
  StatusBadge,
} from "@/app/components/dashboard-ui";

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
  const uniqueActors = new Set(rows.map((row) => String(row.actorEmail ?? "")).filter(Boolean)).size;
  const latestAt = rows[0]?.createdAt ? fmt(rows[0].createdAt) : "—";

  return (
    <DashboardShell
      locale={locale}
      active="audit"
      isAdmin
      title={isArabic ? "سجل التدقيق" : "Audit log"}
      description={isArabic ? "خط زمني محمي لكل تغيير إداري مهم في المتجر." : "A protected timeline of every important administrative change."}
      userName={user.name}
    >
      <div className="dashboard-stat-grid dashboard-stat-grid-three">
        <DashboardStat
          label={isArabic ? "الإجراءات المسجلة" : "Recorded actions"}
          value={rows.length}
          hint={isArabic ? "آخر ١٠٠ إجراء" : "Most recent 100"}
          icon={<FileClock size={21} />}
          tone="blue"
        />
        <DashboardStat
          label={isArabic ? "المستخدمون المنفّذون" : "Active actors"}
          value={uniqueActors}
          hint={isArabic ? "موظفون مميزون" : "Distinct staff members"}
          icon={<UsersRound size={21} />}
          tone="violet"
        />
        <DashboardStat
          label={isArabic ? "آخر نشاط" : "Latest activity"}
          value={<span className="dashboard-stat-date">{latestAt}</span>}
          hint={isArabic ? "بتوقيت الرياض" : "Riyadh time"}
          icon={<Activity size={21} />}
          tone="green"
        />
      </div>

      <DashboardPanel
        title={isArabic ? "التسلسل الزمني" : "Activity timeline"}
        description={isArabic ? "هذا السجل للقراءة فقط ولا يمكن تعديله من لوحة التحكم." : "This record is read-only and cannot be edited from the dashboard."}
        actions={<span className="dashboard-count"><ShieldCheck size={15} /> {isArabic ? "محمي" : "Protected"}</span>}
        className="dashboard-table-panel"
      >
        <div className="data-table-wrap">
          <table className="data-table dashboard-table">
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
                <td><span className="dashboard-date-cell">{fmt(r.createdAt)}</span></td>
                <td>
                  <div className="dashboard-user-cell compact">
                    <span>{String(r.actorEmail ?? "?").charAt(0).toUpperCase()}</span>
                    <div><strong dir="ltr">{String(r.actorEmail ?? "")}</strong></div>
                  </div>
                </td>
                <td>
                  <StatusBadge tone="info">
                    {String(r.action ?? "").replace(/[._]/g, " ")}
                  </StatusBadge>
                </td>
                <td>
                  <div className="dashboard-entity-cell" dir="ltr">
                    <strong>{String(r.entityType ?? "")}</strong>
                    <small>{String(r.entityId ?? "")}</small>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
      </DashboardPanel>
    </DashboardShell>
  );
}
