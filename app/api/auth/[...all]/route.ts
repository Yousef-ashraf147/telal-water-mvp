import { getAuth } from "@/app/lib/auth";
import { isDatabaseConfigured } from "@/app/lib/mongo";
import { verifyTurnstile } from "@/app/lib/turnstile";

/**
 * Better Auth owns every /api/auth/* endpoint: sign-up, sign-in, sign-out, session lookup,
 * password reset and session revocation.
 */
async function handle(request: Request): Promise<Response> {
  if (!isDatabaseConfigured()) {
    return Response.json(
      { error: "Authentication is not configured on this environment." },
      { status: 503 },
    );
  }
  let authRequest = request;
  const pathname = new URL(request.url).pathname;
  const protectedAuthPost =
    request.method === "POST" &&
    (pathname.endsWith("/sign-in/email") || pathname.endsWith("/sign-up/email"));

  if (protectedAuthPost) {
    const body = (await request.clone().json().catch(() => null)) as
      | Record<string, unknown>
      | null;
    if (!body) return Response.json({ error: "Invalid request body." }, { status: 400 });
    if (import.meta.env.PROD) {
      const verification = await verifyTurnstile(request, body.turnstileToken);
      if (!verification.ok) {
        return Response.json({ error: verification.error }, { status: verification.status });
      }
    }

    // Turnstile is an application concern, not a Better Auth field. It is verified in
    // production and intentionally bypassed on localhost, then always stripped before Better
    // Auth's strict body schema receives the request.
    const authBody = { ...body };
    delete authBody.turnstileToken;
    const headers = new Headers(request.headers);
    headers.delete("content-length");
    authRequest = new Request(request.url, {
      method: request.method,
      headers,
      body: JSON.stringify(authBody),
    });
  }

  const auth = await getAuth();
  return auth.handler(authRequest);
}

export const GET = handle;
export const POST = handle;
