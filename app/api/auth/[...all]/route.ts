import { getAuth } from "@/app/lib/auth";
import { isDatabaseConfigured } from "@/app/lib/mongo";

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
  const auth = await getAuth();
  return auth.handler(request);
}

export const GET = handle;
export const POST = handle;
