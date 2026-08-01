"use client";

/**
 * Thin fetch wrappers over the Better Auth HTTP endpoints.
 *
 * We deliberately do NOT use `better-auth/react`. That package touches global scope when the
 * module is evaluated, and because Next renders client components on the server, its module
 * ends up in the Worker bundle - which fails the deploy with "Disallowed operation called
 * within global scope". These endpoints are the same ones its hooks call, so nothing is lost
 * beyond a little sugar, and the client bundle gets smaller.
 *
 * Cookies are set by the server as httpOnly, so `credentials: "same-origin"` is all the session
 * handling the browser needs to do. No token is ever readable from JavaScript.
 */

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role?: "CUSTOMER" | "SALES" | "ADMIN";
  status?: "ACTIVE" | "DISABLED";
  phone?: string | null;
  locale?: string | null;
};

type AuthResult = { error: { message: string; code?: string; status?: number } | null };

const AUTH_REQUEST_TIMEOUT_MS = 20_000;

async function post(path: string, body: unknown): Promise<AuthResult> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), AUTH_REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`/api/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (res.ok) return { error: null };
    const data = (await res.json().catch(() => ({}))) as {
      message?: string;
      error?: string;
      code?: string;
    };
    // The code is carried through so callers can distinguish "already registered" from a
    // genuine failure. Showing one generic message for both leaves people retrying a signup
    // that can never succeed.
    return {
      error: {
        message: data.message ?? data.error ?? `Request failed (${res.status})`,
        code: data.code,
        status: res.status,
      },
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return {
        error: {
          message: "The request timed out. Check your connection and try again.",
          code: "REQUEST_TIMEOUT",
          status: 408,
        },
      };
    }
    return { error: { message: "Network error" } };
  } finally {
    window.clearTimeout(timeout);
  }
}

export const signIn = {
  email: (input: { email: string; password: string; turnstileToken: string }) =>
    post("sign-in/email", input),
};

export const signUp = {
  email: (input: { name: string; email: string; password: string; phone?: string; locale?: string; callbackURL?: string; turnstileToken: string }) =>
    // `role` is intentionally absent. Even if it were sent the server ignores it: the field is
    // declared input:false, so public signup can only ever produce a CUSTOMER.
    post("sign-up/email", input),
};

export const signOut = () => post("sign-out", {});

/**
 * `redirectTo` is where Better Auth points the emailed link. It is a path on this origin, not
 * a caller-supplied absolute URL, so the reset link cannot be aimed at another site.
 */
export const requestPasswordReset = (input: { email: string; redirectTo: string }) =>
  post("request-password-reset", {
    email: input.email,
    redirectTo: `${window.location.origin}${input.redirectTo}`,
  });

export const resetPassword = (input: { newPassword: string; token: string }) =>
  post("reset-password", input);

export const sendVerificationEmail = (input: { email: string; callbackURL: string }) =>
  post("send-verification-email", input);

export async function fetchSession(): Promise<SessionUser | null> {
  try {
    const res = await fetch("/api/auth/get-session", { credentials: "same-origin" });
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: SessionUser } | null;
    return data?.user ?? null;
  } catch {
    return null;
  }
}
