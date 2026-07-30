import type { ReactNode } from "react";
import {
  Boxes,
  ClipboardList,
  FileClock,
  LayoutDashboard,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { PendingLink } from "@/app/components/pending-link";
import type { Locale } from "@/app/lib/catalog";

export type DashboardSection = "overview" | "products" | "staff" | "audit" | "sales";

const NAV_COPY = {
  ar: {
    overview: "نظرة عامة",
    products: "المنتجات",
    staff: "المستخدمون",
    audit: "سجل التدقيق",
    sales: "الطلبات",
    workspace: "مساحة عمل تلال",
  },
  en: {
    overview: "Overview",
    products: "Products",
    staff: "Users",
    audit: "Audit log",
    sales: "Orders",
    workspace: "Telal workspace",
  },
} as const;

const NAV_ITEMS = [
  { key: "overview", href: "admin", icon: LayoutDashboard, adminOnly: true },
  { key: "products", href: "admin#products", icon: Boxes, adminOnly: true },
  { key: "sales", href: "sales", icon: ClipboardList, adminOnly: false },
  { key: "staff", href: "admin/staff", icon: UsersRound, adminOnly: true },
  { key: "audit", href: "admin/audit", icon: FileClock, adminOnly: true },
] as const;

export function DashboardShell({
  locale,
  active,
  isAdmin,
  title,
  description,
  userName,
  actions,
  children,
}: {
  locale: Locale;
  active: DashboardSection;
  isAdmin: boolean;
  title: string;
  description: string;
  userName?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const t = NAV_COPY[locale];
  const visibleItems = NAV_ITEMS.filter((item) => isAdmin || !item.adminOnly);

  return (
    <main className="dashboard-page">
      <header className="dashboard-hero">
        <div className="dashboard-hero-orb dashboard-hero-orb-one" aria-hidden="true" />
        <div className="dashboard-hero-orb dashboard-hero-orb-two" aria-hidden="true" />
        <div className="dashboard-hero-copy">
          <p className="dashboard-kicker">
            <ShieldCheck size={16} aria-hidden="true" />
            {t.workspace}
          </p>
          <h1>{title}</h1>
          <p>{description}</p>
          {userName && <span className="dashboard-user">{userName}</span>}
        </div>
        {actions && <div className="dashboard-hero-actions">{actions}</div>}
      </header>

      <nav className="dashboard-nav" aria-label={locale === "ar" ? "تنقل لوحة التحكم" : "Dashboard navigation"}>
        {visibleItems.map(({ key, href, icon: Icon }) => {
          const selected = active === key || (active === "products" && key === "products");
          return (
            <PendingLink
              key={key}
              href={`/${locale}/${href}`}
              className={selected ? "is-active" : undefined}
              aria-current={selected ? "page" : undefined}
            >
              <Icon size={17} aria-hidden="true" />
              <span>{t[key]}</span>
            </PendingLink>
          );
        })}
      </nav>

      <div className="dashboard-content">{children}</div>
    </main>
  );
}

export function DashboardStat({
  label,
  value,
  hint,
  icon,
  tone = "blue",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon: ReactNode;
  tone?: "blue" | "cyan" | "green" | "gold" | "violet";
}) {
  return (
    <article className={`dashboard-stat dashboard-stat-${tone}`}>
      <span className="dashboard-stat-icon" aria-hidden="true">{icon}</span>
      <div>
        <span className="dashboard-stat-label">{label}</span>
        <strong>{value}</strong>
        {hint && <small>{hint}</small>}
      </div>
    </article>
  );
}

export function DashboardPanel({
  title,
  description,
  actions,
  children,
  id,
  className = "",
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <section id={id} className={`dashboard-panel ${className}`.trim()}>
      {(title || description || actions) && (
        <div className="dashboard-panel-header">
          <div>
            {title && <h2>{title}</h2>}
            {description && <p>{description}</p>}
          </div>
          {actions && <div className="dashboard-panel-actions">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatusBadge({
  children,
  tone = "neutral",
  dot = true,
}: {
  children: ReactNode;
  tone?: "neutral" | "new" | "info" | "success" | "warning" | "danger" | "muted";
  dot?: boolean;
}) {
  return (
    <span className={`dashboard-badge dashboard-badge-${tone}`}>
      {dot && <i aria-hidden="true" />}
      {children}
    </span>
  );
}

