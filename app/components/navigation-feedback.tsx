"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Locale } from "@/app/lib/catalog";

const NAVIGATION_START_EVENT = "telal:navigation-start";
const MAXIMUM_WAIT_MS = 15_000;
const MINIMUM_VISIBLE_MS = 280;

type NavigationStartDetail = {
  href?: string;
};

/**
 * Starts the shared page-transition indicator before a programmatic redirect.
 * Regular internal links are detected automatically by NavigationFeedback.
 */
export function startNavigationFeedback(href?: string) {
  if (typeof window === "undefined") return;

  // Commit the overlay before a full-document redirect can tear down React.
  flushSync(() => {
    window.dispatchEvent(
      new CustomEvent<NavigationStartDetail>(NAVIGATION_START_EVENT, {
        detail: { href },
      }),
    );
  });
}

function resolveInternalDestination(href?: string) {
  if (!href) return null;

  try {
    const destination = new URL(href, window.location.href);
    if (destination.origin !== window.location.origin) return null;
    return `${destination.pathname}${destination.search}`;
  } catch {
    return null;
  }
}

/**
 * One navigation listener for the entire storefront and staff area.
 *
 * This catches ordinary Next.js links at the document level, while the exported helper
 * covers redirects started from form handlers. A timeout is kept as a safety net so a
 * cancelled navigation can never leave the interface blocked.
 */
export function NavigationFeedback({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  const startedAtRef = useRef(0);
  const originRef = useRef<string | null>(null);
  const targetRef = useRef<string | null>(null);
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finish = useCallback(() => {
    const elapsed = Date.now() - startedAtRef.current;
    const delay = Math.max(0, MINIMUM_VISIBLE_MS - elapsed);

    if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
    finishTimerRef.current = setTimeout(() => setPending(false), delay);
  }, []);

  const start = useCallback((href?: string) => {
    if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
    startedAtRef.current = Date.now();
    originRef.current = `${window.location.pathname}${window.location.search}`;
    targetRef.current = resolveInternalDestination(href);
    setPending(true);
  }, []);

  useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;

      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      let destination: URL;
      try {
        destination = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (
        destination.origin !== window.location.origin ||
        !["http:", "https:"].includes(destination.protocol)
      ) {
        return;
      }

      const currentRoute = `${window.location.pathname}${window.location.search}`;
      const destinationRoute = `${destination.pathname}${destination.search}`;

      // Same-page anchor jumps are immediate and should not briefly cover the page.
      if (currentRoute === destinationRoute) return;
      start(destination.href);
    };

    const onProgrammaticNavigation = (event: Event) => {
      const detail = (event as CustomEvent<NavigationStartDetail>).detail;
      start(detail?.href);
    };

    const onDocumentSubmit = (event: SubmitEvent) => {
      if (event.defaultPrevented || !(event.target instanceof HTMLFormElement)) return;

      const form = event.target;
      if ((form.method || "get").toLowerCase() !== "get") return;

      const destination = new URL(form.action || window.location.href, window.location.href);
      if (destination.origin !== window.location.origin) return;

      destination.search = "";
      for (const [name, value] of new FormData(form).entries()) {
        if (typeof value === "string" && value) destination.searchParams.append(name, value);
      }
      start(destination.href);
    };

    const onHistoryNavigation = () => start(window.location.href);

    document.addEventListener("click", onDocumentClick, true);
    document.addEventListener("submit", onDocumentSubmit);
    window.addEventListener(NAVIGATION_START_EVENT, onProgrammaticNavigation);
    window.addEventListener("popstate", onHistoryNavigation);

    return () => {
      document.removeEventListener("click", onDocumentClick, true);
      document.removeEventListener("submit", onDocumentSubmit);
      window.removeEventListener(NAVIGATION_START_EVENT, onProgrammaticNavigation);
      window.removeEventListener("popstate", onHistoryNavigation);
    };
  }, [start]);

  useEffect(() => {
    if (!pending) return;

    const checkDestination = () => {
      const currentRoute = `${window.location.pathname}${window.location.search}`;
      // Finish for the requested URL or for a server-side redirect to a different route.
      if (
        (targetRef.current && currentRoute === targetRef.current) ||
        (originRef.current && currentRoute !== originRef.current)
      ) {
        finish();
      }
    };

    checkDestination();
    const destinationPoll = window.setInterval(checkDestination, 80);
    const safetyTimeout = window.setTimeout(finish, MAXIMUM_WAIT_MS);

    return () => {
      window.clearInterval(destinationPoll);
      window.clearTimeout(safetyTimeout);
    };
  }, [finish, pathname, pending]);

  useEffect(
    () => () => {
      if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
    },
    [],
  );

  if (!pending) return null;

  const message = locale === "ar" ? "جارٍ الانتقال إلى الصفحة…" : "Opening the page…";

  return (
    <div className="navigation-feedback" role="status" aria-live="assertive" aria-label={message}>
      <span className="navigation-progress" aria-hidden="true" />
      <span className="sr-only">{message}</span>
    </div>
  );
}
