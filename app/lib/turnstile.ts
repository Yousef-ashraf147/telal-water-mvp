const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const VERIFY_TIMEOUT_MS = 8_000;
export const TURNSTILE_ACTION = "turnstile-spin-v2";
// Cloudflare publishes this dummy pair specifically for localhost and automated tests.
// It is not a credential and cannot validate real production Turnstile tokens.
const DEVELOPMENT_SITE_KEY = "1x00000000000000000000AA";
const DEVELOPMENT_SECRET = "1x0000000000000000000000000000000AA";

function isDevelopmentEnvironment(): boolean {
  return process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test";
}

/** Public key used by server-rendered forms. Production still fails closed if its real key is absent. */
export function getTurnstileSiteKey(): string {
  return process.env.TURNSTILE_SITE_KEY ??
    (isDevelopmentEnvironment() ? DEVELOPMENT_SITE_KEY : "");
}

type VerifyResponse = {
  success?: boolean;
  hostname?: string;
  action?: string;
  "error-codes"?: string[];
};

export type TurnstileResult =
  | { ok: true }
  | { ok: false; status: 403 | 503; error: string };

/** Canonical server-side Turnstile verification. Browser-provided tokens are never trusted. */
export async function verifyTurnstile(
  request: Request,
  token: unknown,
): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET ??
    (isDevelopmentEnvironment() ? DEVELOPMENT_SECRET : undefined);
  if (!secret) {
    return {
      ok: false,
      status: 503,
      error: "Bot protection is not configured on this environment.",
    };
  }
  if (typeof token !== "string" || token.length < 10 || token.length > 2048) {
    return { ok: false, status: 403, error: "Complete the security check and try again." };
  }

  const remoteIp =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const response = await fetch(VERIFY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    body: new URLSearchParams({
      secret,
      response: token,
      ...(remoteIp ? { remoteip: remoteIp } : {}),
      idempotency_key: crypto.randomUUID(),
    }),
  }).catch(() => null);
  if (!response) {
    return { ok: false, status: 503, error: "Security verification is unavailable." };
  }

  const result = (await response.json().catch(() => ({}))) as VerifyResponse;
  if (!result.success || result.action !== TURNSTILE_ACTION) {
    const codes = result["error-codes"] ?? [];
    console.warn(
      JSON.stringify({
        message: "turnstile rejected",
        action: result.action,
        codes,
      }),
    );
    const expiredOrReused = codes.includes("timeout-or-duplicate");
    return {
      ok: false,
      status: 403,
      error: expiredOrReused
        ? "Security check expired or was already used. Complete the new check and try again."
        : "Security verification failed. Try again.",
    };
  }

  const allowed = (process.env.TURNSTILE_ALLOWED_HOSTNAMES ?? "")
    .split(",")
    .map((hostname) => hostname.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length > 0 && (!result.hostname || !allowed.includes(result.hostname.toLowerCase()))) {
    return { ok: false, status: 403, error: "Security verification hostname mismatch." };
  }
  return { ok: true };
}
