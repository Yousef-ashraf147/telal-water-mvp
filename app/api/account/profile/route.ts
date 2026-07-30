import { withAuthorization } from "@/app/lib/authz";
import { normalizedProfile, profileInputSchema, databaseId } from "@/app/lib/customer-account";
import { withDb } from "@/app/lib/mongo";

export const GET = withAuthorization(async (user) =>
  withDb(async (db) => {
    const document = await db.collection("users").findOne(
      { _id: (await databaseId(user.id)) as never },
      { projection: { name: 1, email: 1, phone: 1, emailVerified: 1 } },
    );
    if (!document) return Response.json({ error: "User not found" }, { status: 404 });
    return Response.json({
      profile: {
        name: String(document.name ?? ""),
        email: String(document.email ?? ""),
        phone: String(document.phone ?? ""),
        emailVerified: Boolean(document.emailVerified),
      },
    });
  }),
);

export const PATCH = withAuthorization(async (user, request) => {
  const parsed = profileInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Enter a valid name and Saudi mobile number." }, { status: 400 });
  }
  const profile = normalizedProfile(parsed.data);
  return withDb(async (db) => {
    const result = await db.collection("users").updateOne(
      { _id: (await databaseId(user.id)) as never },
      { $set: { ...profile, updatedAt: new Date() } },
    );
    if (!result.matchedCount) return Response.json({ error: "User not found" }, { status: 404 });
    return Response.json({ profile: { ...profile, email: user.email } });
  });
});
