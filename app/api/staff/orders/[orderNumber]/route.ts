import { z } from "zod";
import { withAuthorization } from "@/app/lib/authz";
import { withDb } from "@/app/lib/mongo";
import { recordAudit } from "@/app/lib/audit";

const operationSchema = z
  .object({
    status: z.enum(["new", "contacted", "done"]).optional(),
    expectedStatus: z.enum(["new", "contacted", "done"]).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .refine((value) => Boolean(value.status || value.note), {
    message: "Choose a status or enter a note.",
  });

type RouteContext = { params: Promise<{ orderNumber: string }> };

export async function PATCH(request: Request, context: RouteContext): Promise<Response> {
  const { orderNumber } = await context.params;
  return withAuthorization(async (actor, authorizedRequest) => {
    const parsed = operationSchema.safeParse(await authorizedRequest.json().catch(() => null));
    if (!parsed.success) {
      return Response.json({ error: "Choose a valid status or enter a note of up to 500 characters." }, { status: 400 });
    }

    return withDb(async (db) => {
      const orders = db.collection("orders");
      const order = await orders.findOne({ orderNumber });
      if (!order) return Response.json({ error: "Order not found" }, { status: 404 });
      const currentStatus = String(order.status ?? "new");
      if (parsed.data.expectedStatus && parsed.data.expectedStatus !== currentStatus) {
        return Response.json(
          { error: "This order changed in another session. Refresh and try again.", currentStatus },
          { status: 409 },
        );
      }

      const nextStatus = parsed.data.status ?? currentStatus;
      const statusChanged = nextStatus !== currentStatus;
      const now = new Date();
      if (statusChanged) {
        const update = await orders.updateOne(
          { orderNumber, status: currentStatus },
          {
            $set: {
              status: nextStatus,
              fulfillmentUpdatedAt: now,
              fulfillmentUpdatedBy: actor.id,
              updatedAt: now,
            },
          },
        );
        if (update.modifiedCount !== 1) {
          const latest = await orders.findOne({ orderNumber }, { projection: { status: 1 } });
          return Response.json(
            {
              error: "This order changed in another session. Refresh and try again.",
              currentStatus: String(latest?.status ?? currentStatus),
            },
            { status: 409 },
          );
        }
      }

      const event = {
        orderId: orderNumber,
        type: statusChanged ? "status_changed" : "fulfillment_note",
        previousStatus: statusChanged ? currentStatus : null,
        status: nextStatus,
        note: parsed.data.note?.trim() || null,
        actorId: actor.id,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.role,
        createdAt: now,
      };
      await db.collection("order_events").insertOne(event);
      await recordAudit(
        db,
        actor,
        statusChanged ? "order.status_change" : "order.note",
        { type: "order", id: orderNumber },
        { from: currentStatus, to: nextStatus, hasNote: Boolean(event.note) },
      );

      return Response.json({
        ok: true,
        status: nextStatus,
        event: { ...event, createdAt: now.toISOString() },
      });
    });
  }, "SALES", "ADMIN")(request);
}
