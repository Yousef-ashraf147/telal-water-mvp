"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { Locale } from "@/app/lib/catalog";

const TURNSTILE_ACTION = "turnstile-spin-v2";
const TURNSTILE_SCRIPT_ID = "telal-turnstile-api";
const TURNSTILE_SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const SCRIPT_LOAD_TIMEOUT_MS = 15_000;
const CHALLENGE_WAIT_TIMEOUT_MS = 25_000;

type WidgetStatus = "loading" | "ready" | "success" | "recovering" | "slow" | "error";

type TurnstileApi = {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      theme: "light";
      size: "flexible";
      language: "ar" | "en";
      appearance: "always";
      retry: "auto";
      "retry-interval": number;
      "refresh-expired": "auto";
      "refresh-timeout": "auto";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "timeout-callback": () => void;
      "error-callback": (errorCode: string) => boolean;
      "unsupported-callback": () => void;
    },
  ): string;
  remove(widgetId: string): void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let turnstileLoadPromise: Promise<TurnstileApi> | null = null;

/**
 * Loads Cloudflare's API once for the whole SPA. A rejected or timed-out load is deliberately
 * forgotten so a mobile visitor can retry without refreshing the entire login page.
 */
function loadTurnstileApi(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (turnstileLoadPromise) return turnstileLoadPromise;

  const loadAttempt = new Promise<TurnstileApi>((resolve, reject) => {
    let script = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
    const timers: { pollId?: number; timeoutId?: number } = {};

    const cleanup = () => {
      if (timers.pollId !== undefined) window.clearInterval(timers.pollId);
      if (timers.timeoutId !== undefined) window.clearTimeout(timers.timeoutId);
      script?.removeEventListener("load", checkReady);
      script?.removeEventListener("error", handleError);
    };

    const checkReady = () => {
      if (!window.turnstile) return;
      cleanup();
      resolve(window.turnstile);
    };

    const handleError = () => {
      cleanup();
      script?.remove();
      reject(new Error("Turnstile script could not be loaded."));
    };

    if (!script) {
      script = document.createElement("script");
      script.id = TURNSTILE_SCRIPT_ID;
      script.src = TURNSTILE_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.setAttribute("fetchpriority", "high");
      document.head.appendChild(script);
    }

    script.addEventListener("load", checkReady);
    script.addEventListener("error", handleError);
    // The load event may have fired before this component mounted during an SPA navigation.
    // Polling closes that race and also covers browsers that restore the page from bfcache.
    timers.pollId = window.setInterval(checkReady, 100);
    timers.timeoutId = window.setTimeout(() => {
      cleanup();
      if (!window.turnstile) script?.remove();
      reject(new Error("Turnstile script load timed out."));
    }, SCRIPT_LOAD_TIMEOUT_MS);
    checkReady();
  });

  turnstileLoadPromise = loadAttempt.catch((error) => {
    turnstileLoadPromise = null;
    throw error;
  });
  return turnstileLoadPromise;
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
  const onTokenRef = useRef(onToken);
  const challengeTimer = useRef<number | null>(null);
  const [status, setStatus] = useState<WidgetStatus>("loading");
  const [attempt, setAttempt] = useState(0);
  const reactId = useId();
  const isArabic = locale === "ar";

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  const clearChallengeTimer = useCallback(() => {
    if (challengeTimer.current !== null) {
      window.clearTimeout(challengeTimer.current);
      challengeTimer.current = null;
    }
  }, []);

  const watchForSlowChallenge = useCallback(() => {
    clearChallengeTimer();
    challengeTimer.current = window.setTimeout(() => {
      setStatus((current) => current === "success" ? current : "slow");
    }, CHALLENGE_WAIT_TIMEOUT_MS);
  }, [clearChallengeTimer]);

  const retry = useCallback(() => {
    onTokenRef.current("");
    clearChallengeTimer();
    if (widgetId.current && window.turnstile) {
      try {
        window.turnstile.remove(widgetId.current);
      } catch {
        // A mobile browser may already have discarded the iframe; remounting is still safe.
      }
    }
    widgetId.current = null;
    if (container.current) container.current.replaceChildren();
    setStatus("loading");
    setAttempt((value) => value + 1);
  }, [clearChallengeTimer]);

  useEffect(() => {
    if (!siteKey || !container.current) return;

    let cancelled = false;
    const currentContainer = container.current;
    setStatus("loading");
    onTokenRef.current("");

    void loadTurnstileApi()
      .then((api) => {
        if (cancelled || !currentContainer.isConnected || widgetId.current) return;

        try {
          widgetId.current = api.render(currentContainer, {
            sitekey: siteKey,
            action: TURNSTILE_ACTION,
            theme: "light",
            size: "flexible",
            language: locale,
            appearance: "always",
            retry: "auto",
            "retry-interval": 5_000,
            "refresh-expired": "auto",
            "refresh-timeout": "auto",
            callback: (token) => {
              clearChallengeTimer();
              setStatus("success");
              onTokenRef.current(token);
            },
            "expired-callback": () => {
              onTokenRef.current("");
              setStatus("recovering");
              watchForSlowChallenge();
            },
            "timeout-callback": () => {
              onTokenRef.current("");
              setStatus("recovering");
              watchForSlowChallenge();
            },
            "error-callback": () => {
              onTokenRef.current("");
              setStatus("recovering");
              watchForSlowChallenge();
              // Falsy lets Turnstile's configured automatic retry handle transient mobile errors.
              return false;
            },
            "unsupported-callback": () => {
              onTokenRef.current("");
              clearChallengeTimer();
              setStatus("error");
            },
          });
          setStatus("ready");
          watchForSlowChallenge();
        } catch {
          setStatus("error");
        }
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });

    return () => {
      cancelled = true;
      clearChallengeTimer();
      if (widgetId.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetId.current);
        } catch {
          // The iframe can disappear during mobile bfcache restoration or route replacement.
        }
      }
      widgetId.current = null;
      currentContainer.replaceChildren();
    };
  }, [
    attempt,
    clearChallengeTimer,
    locale,
    siteKey,
    watchForSlowChallenge,
  ]);

  useEffect(() => {
    const retryWhenOnline = () => {
      if (status === "error" || status === "slow") retry();
    };
    window.addEventListener("online", retryWhenOnline);
    return () => window.removeEventListener("online", retryWhenOnline);
  }, [retry, status]);

  if (!siteKey) {
    return (
      <p className="form-error" role="alert">
        {isArabic
          ? "الحماية الآلية غير مهيأة. يرجى التواصل مع الإدارة."
          : "Bot protection is not configured. Contact the administrator."}
      </p>
    );
  }

  const showsProgress = status === "loading" || status === "recovering";
  const needsManualRetry = status === "slow" || status === "error";

  return (
    <div
      className={`turnstile-field is-${status}`}
      id={`turnstile-${reactId.replaceAll(":", "")}`}
    >
      <div className="turnstile-container" ref={container} />

      {showsProgress && (
        <p className="turnstile-status" role="status" aria-live="polite">
          <span className="turnstile-spinner" aria-hidden="true" />
          {status === "recovering"
            ? (isArabic ? "جارٍ إعادة محاولة التحقق الأمني…" : "Retrying the security check…")
            : (isArabic ? "جارٍ تحميل التحقق الأمني…" : "Loading the security check…")}
        </p>
      )}

      {needsManualRetry && (
        <div className="turnstile-recovery" role="alert">
          <p>
            {status === "slow"
              ? (isArabic
                ? "يستغرق التحقق وقتًا أطول من المعتاد. تأكد من اتصالك ثم أعد المحاولة."
                : "The security check is taking longer than usual. Check your connection and retry.")
              : (isArabic
                ? "تعذّر تحميل التحقق الأمني. تحقق من اتصالك أو عطّل مانع الإعلانات ثم أعد المحاولة."
                : "The security check could not load. Check your connection or ad blocker, then retry.")}
          </p>
          <button type="button" onClick={retry}>
            <RefreshCw size={15} />
            {isArabic ? "إعادة تحميل التحقق" : "Reload security check"}
          </button>
        </div>
      )}
    </div>
  );
}
