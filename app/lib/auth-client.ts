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

type AuthResult = { error: { message: string } | null };

async function post(path: string, body: unknown): Promise<AuthResult> {
  try {
    const res = await fetch(`/api/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    });
    if (res.ok) return { error: null };
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    return { error: { message: data.message ?? `Request failed (${res.status})` } };
  } catch {
    return { error: { message: "Network error" } };
  }
}

export const signIn = {
  email: (input: { email: string; password: string }) => post("sign-in/email", input),
};

export const signUp = {
  email: (input: { name: string; email: string; password: string; phone?: string; locale?: string }) =>
    // `role` is intentionally absent. Even if it were sent the server ignores it: the field is
    // declared input:false, so public signup can only ever produce a CUSTOMER.
    post("sign-up/email", input),
};

export const signOut = () => post("sign-out", {});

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
