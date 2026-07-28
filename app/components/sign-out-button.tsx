"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { signOut } from "@/app/lib/auth-client";
import type { Locale } from "@/app/lib/catalog";

export function SignOutButton({ locale }: { locale: Locale }) {
  const [busy, setBusy] = useState(false);
  const isArabic = locale === "ar";

  return (
    <button
      type="button"
      className="secondary-button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await signOut();
        // refresh() clears the server-rendered session state; push alone would keep it cached.
        window.location.assign(`/${locale}`);
      }}
    >
      <LogOut size={16} />
      {busy ? (isArabic ? "جارٍ الخروج…" : "Signing out…") : isArabic ? "تسجيل الخروج" : "Sign out"}
    </button>
  );
}
