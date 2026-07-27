"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, LayoutDashboard, LogIn, LogOut, Receipt, UserRound } from "lucide-react";
import { fetchSession, signOut, type SessionUser } from "@/app/lib/auth-client";
import type { Locale } from "@/app/lib/catalog";

const COPY = {
  ar: { signIn: "دخول", account: "حسابي", orders: "طلباتي", admin: "الإدارة", sales: "المبيعات", signOut: "خروج", menu: "قائمة الحساب" },
  en: { signIn: "Sign in", account: "Account", orders: "My orders", admin: "Admin", sales: "Sales", signOut: "Sign out", menu: "Account menu" },
} as const;

/**
 * Session-aware header control. The links it reveals are a convenience only — every staff route
 * re-checks the role on the server, so hiding a link is never the thing keeping anyone out.
 */
export function AccountMenu({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetchSession().then((u) => {
      if (alive) { setUser(u); setLoading(false); }
    });
    return () => { alive = false; };
  }, []);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Render the signed-out control while loading rather than a spinner: the header must not
  // shift once the session resolves.
  if (loading || !user) {
    return (
      <Link href={`/${locale}/login`} className="icon-text-button">
        <LogIn size={17} />
        <span>{t.signIn}</span>
      </Link>
    );
  }

  const role = user.role ?? "CUSTOMER";
  const firstName = (user.name ?? "").trim().split(/\s+/)[0] || t.account;

  return (
    <div className="account-menu" ref={wrapRef}>
      <button
        type="button"
        className="icon-text-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t.menu}
        onClick={() => setOpen((v) => !v)}
      >
        <UserRound size={17} />
        <span className="account-menu-name">{firstName}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>

      {open && (
        <div className="account-dropdown" role="menu">
          <Link role="menuitem" href={`/${locale}/account`} onClick={() => setOpen(false)}>
            <Receipt size={15} /> {t.orders}
          </Link>
          {role === "ADMIN" && (
            <Link role="menuitem" href={`/${locale}/admin`} onClick={() => setOpen(false)}>
              <LayoutDashboard size={15} /> {t.admin}
            </Link>
          )}
          {(role === "ADMIN" || role === "SALES") && (
            <Link role="menuitem" href={`/${locale}/sales`} onClick={() => setOpen(false)}>
              <LayoutDashboard size={15} /> {t.sales}
            </Link>
          )}
          <button
            role="menuitem"
            type="button"
            onClick={async () => {
              setOpen(false);
              await signOut();
              router.push(`/${locale}`);
              router.refresh();
            }}
          >
            <LogOut size={15} /> {t.signOut}
          </button>
        </div>
      )}
    </div>
  );
}
