"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * A Link that shows it is working.
 *
 * A plain <Link> gives no feedback between the click and the next route painting. On a slow
 * connection the button just sits there and people click it again. This routes the navigation
 * through a transition so the pending state is observable, and swaps in a small spinner.
 *
 * `loading.tsx` still handles the destination's own render; this covers the gap before it.
 */
export function PendingLink({
  href,
  className,
  children,
  pendingLabel,
  role,
  ariaLabel,
  onNavigate,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
  /** Replaces the label while navigating. Omit to keep the label and just add the spinner. */
  pendingLabel?: string;
  /** Passed through so menu items can keep their ARIA role. */
  role?: string;
  /** Accessible name for icon-only responsive variants. */
  ariaLabel?: string;
  /** Fires once the navigation is accepted — used to close a menu or drawer. */
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Link
      href={href}
      className={className}
      role={role}
      aria-label={ariaLabel}
      aria-busy={pending || undefined}
      onClick={(event) => {
        // Let the browser handle modified clicks (new tab, new window, download).
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        onNavigate?.();
        startTransition(() => router.push(href));
      }}
    >
      {pending && <span className="inline-spinner" aria-hidden="true" />}
      {pending && pendingLabel ? pendingLabel : children}
    </Link>
  );
}
