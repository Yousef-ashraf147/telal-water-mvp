import type { Db } from "mongodb";
import type { SessionUser } from "@/app/lib/authz";

/**
 * Append-only record of staff actions. Every Admin mutation and every export of customer data
 * writes one. Never log passwords, tokens, secrets, or whole request bodies — only a short,
 * safe summary of what changed.
 */
export type AuditAction =
  | "product.update"
  | "product.publish"
  | "product.archive"
  | "product.restore"
  | "staff.create"
  | "staff.role_change"
  | "staff.disable"
  | "staff.enable"
  | "order.status_change"
  | "order.note"
  | "orders.export";

export async function recordAudit(
  db: Db,
  actor: SessionUser,
  action: AuditAction,
  entity: { type: string; id: string },
  summary?: Record<string, unknown>,
): Promise<void> {
  try {
    await db.collection("audit_logs").insertOne({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action,
      entityType: entity.type,
      entityId: entity.id,
      summary: summary ?? null,
      createdAt: new Date(),
    });
  } catch (error) {
    // Auditing must never break the operation it is describing. Losing a log line is bad;
    // failing a legitimate admin action because the log write failed is worse.
    console.error("[audit] failed to record", action, error);
  }
}
