import { headers } from "next/headers";
import { getAuth, type Role } from "@/app/lib/auth";

/**
 * The single place role logic lives. No route, page or component may re-derive permissions;
 * they call these helpers. Page-level redirects are a convenience for humans — the API checks
 * here are the actual security boundary.
 */

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: "ACTIVE" | "DISABLED";
  phone?: string | null;
  locale?: string | null;
};

export class AuthorizationError extends Error {
  constructor(
    readonly status: 401 | 403,
    message: string,
  ) {
    super(message);
    this.name = "AuthorizationError";
  }
}

/** Returns the signed-in user, or null. A DISABLED account is treated as signed out. */
export async function getCurrentSession(): Promise<SessionUser | null> {
  try {
    const auth = await getAuth();
    const result = await auth.api.getSession({ headers: await headers() });
    const user = result?.user as SessionUser | undefined;
    if (!user) return null;
    // Disabling an account must take effect immediately, not when its session expires.
    if (user.status === "DISABLED") return null;
    return user;
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentSession();
  if (!user) throw new AuthorizationError(401, "Authentication required");
  return user;
}

/** Accepts any one of the given roles. ADMIN is not implicitly granted other roles. */
export async function requireRole(...allowed: Role[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!allowed.includes(user.role)) throw new AuthorizationError(403, "Insufficient permissions");
  return user;
}

export function canManageProducts(user: SessionUser | null): boolean {
  return user?.role === "ADMIN";
}

export function canViewAllOrders(user: SessionUser | null): boolean {
  return user?.role === "SALES" || user?.role === "ADMIN";
}

export function canManageStaff(user: SessionUser | null): boolean {
  return user?.role === "ADMIN";
}

/**
 * Wraps a route handler so authorization failures become clean localized JSON instead of a 500.
 * Anything else is logged and returned as a generic 500 — never leak internals to the browser.
 */
export function withAuthorization(
  handler: (user: SessionUser, request: Request) => Promise<Response>,
  ...allowed: Role[]
) {
  return async (request: Request): Promise<Response> => {
    try {
      const user = allowed.length ? await requireRole(...allowed) : await requireUser();
      return await handler(user, request);
    } catch (error) {
      if (error instanceof AuthorizationError) {
        const isArabic = request.headers.get("accept-language")?.startsWith("ar") ?? false;
        const message =
          error.status === 401
            ? isArabic
              ? "يجب تسجيل الدخول للمتابعة."
              : "You need to sign in to continue."
            : isArabic
              ? "ليست لديك صلاحية لتنفيذ هذا الإجراء."
              : "You do not have permission to perform this action.";
        return Response.json({ error: message }, { status: error.status });
      }
      console.error("[authz] unexpected error", error);
      return Response.json({ error: "Unexpected server error" }, { status: 500 });
    }
  };
}
