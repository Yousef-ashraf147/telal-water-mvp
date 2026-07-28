import { z } from "zod";
import { withDb } from "@/app/lib/mongo";
import { withAuthorization } from "@/app/lib/authz";
import { recordAudit } from "@/app/lib/audit";

/** Admin-only staff administration: role changes and enable/disable. */

const patchSchema = z.object({
  userId: z.string().min(1).max(64),
  role: z.enum(["CUSTOMER", "SALES", "ADMIN"]).optional(),
  status: z.enum(["ACTIVE", "DISABLED"]).optional(),
});

/**
 * Imported dynamically. A static `import { ObjectId } from "mongodb"` drags the driver into the
 * module graph, and the driver does work at import time that Workers reject outright:
 * "Disallowed operation called within global scope". The deploy fails, not the request.
 */
async function asId(value: string): Promise<unknown> {
  const { ObjectId } = await import("mongodb");
  try {
    return new ObjectId(value);
  } catch {
    return value;
  }
}

export const PATCH = withAuthorization(async (actor, request) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid payload" }, { status: 400 });
  const { userId, role, status } = parsed.data;
  if (!role && !status) return Response.json({ error: "Nothing to change" }, { status: 400 });

  return withDb(async (db) => {
    const users = db.collection("users");
    const target = await users.findOne({ _id: (await asId(userId)) as never });
    if (!target) return Response.json({ error: "User not found" }, { status: 404 });

    const losesAdmin =
      target.role === "ADMIN" && ((role && role !== "ADMIN") || status === "DISABLED");

    if (losesAdmin) {
      const otherAdmins = await users.countDocuments({
        role: "ADMIN",
        status: "ACTIVE",
        _id: { $ne: target._id },
      });
      // Without this the store can be locked out of its own admin surface permanently.
      if (otherAdmins === 0) {
        return Response.json(
          { error: "This is the last active admin and cannot be demoted or disabled." },
          { status: 409 },
        );
      }
    }

    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (role) set.role = role;
    if (status) set.status = status;

    await users.updateOne({ _id: target._id }, { $set: set });

    // A role or status change must invalidate existing sessions immediately; otherwise a
    // demoted user keeps their old permissions until the cookie happens to expire.
    //
    // Match both representations. Better Auth's Mongo adapter stores session.userId as an
    // ObjectId, so the obvious `String(target._id)` comparison silently matches nothing and
    // the revocation quietly does nothing at all — it reports success having deleted zero rows.
    const revoked = await db
      .collection("sessions")
      .deleteMany({ userId: { $in: [target._id, String(target._id)] } });

    if (role) await recordAudit(db, actor, "staff.role_change", { type: "user", id: String(target._id) }, { from: target.role, to: role });
    if (status) await recordAudit(db, actor, status === "DISABLED" ? "staff.disable" : "staff.enable", { type: "user", id: String(target._id) }, { email: target.email });

    return Response.json({ ok: true, sessionsRevoked: revoked.deletedCount });
  });
}, "ADMIN");
