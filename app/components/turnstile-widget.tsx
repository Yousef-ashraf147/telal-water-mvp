"use client";

import Script from "next/script";
import { useCallback, useEffect, useId, useRef } from "react";
import type { Locale } from "@/app/lib/catalog";

const TURNSTILE_ACTION = "turnstile-spin-v2";

declare global {
  interface Window {
    turnstile?: {
      render(
        container: HTMLElement,
        options: {
          sitekey: string;
          action: string;
          theme: "light";
          size: "flexible";
          callback: (token: string) => void;
          "expired-callback": () => void;
          "error-callback": () => void;
        },
      ): string;
      remove(widgetId: string): void;
    };
  }
}

export function TurnstileWidget({
  siteKey,
  locale,
  onToken,
}: {
  siteKey: string;
  locale: Locale;
  onToken: (token: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const reactId = useId();

  const render = useCallback(() => {
    if (!siteKey || !container.current || !window.turnstile || widgetId.current) return;
    widgetId.current = window.turnstile.render(container.current, {
      sitekey: siteKey,
      action: TURNSTILE_ACTION,
      theme: "light",
      size: "flexible",
      callback: onToken,
      "expired-callback": () => onToken(""),
      "error-callback": () => onToken(""),
    });
  }, [onToken, siteKey]);

  useEffect(() => {
    render();
    return () => {
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [render]);

  if (!siteKey) {
    return (
      <p className="form-error" role="alert">
        {locale === "ar"
          ? "الحماية الآلية غير مهيأة. يرجى التواصل مع الإدارة."
          : "Bot protection is not configured. Contact the administrator."}
      </p>
    );
  }

  return (
    <div className="turnstile-field" id={`turnstile-${reactId.replaceAll(":", "")}`}>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onLoad={render}
      />
      <div ref={container} />
    </div>
  );
}
