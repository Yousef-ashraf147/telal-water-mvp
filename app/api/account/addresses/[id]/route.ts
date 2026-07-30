import { addressDto, addressInputSchema, databaseId } from "@/app/lib/customer-account";
import { withAuthorization } from "@/app/lib/authz";
import { withDb } from "@/app/lib/mongo";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext): Promise<Response> {
  const { id } = await context.params;
  return withAuthorization(async (user, authorizedRequest) => {
    const isArabic = authorizedRequest.headers.get("accept-language")?.toLowerCase().startsWith("ar") ?? false;
    const parsed = addressInputSchema.safeParse(await authorizedRequest.json().catch(() => null));
    if (!parsed.success) {
      return Response.json(
        { error: isArabic ? "أكمل جميع بيانات العنوان وثبّت موقع التوصيل." : "Complete every address field and capture the location." },
        { status: 400 },
      );
    }
    return withDb(async (db) => {
      const addresses = db.collection("customer_addresses");
      const _id = await databaseId(id);
      const existing = await addresses.findOne({ _id: _id as never, userId: user.id });
      if (!existing) {
        return Response.json({ error: isArabic ? "العنوان غير موجود." : "Address not found." }, { status: 404 });
      }

      const now = new Date();
      if (parsed.data.isDefault) {
        await addresses.updateMany(
          { userId: user.id, isDefault: true, _id: { $ne: existing._id } },
          { $set: { isDefault: false, updatedAt: now } },
        );
      }
      await addresses.updateOne(
        { _id: existing._id, userId: user.id },
        { $set: { ...parsed.data, isDefault: parsed.data.isDefault || existing.isDefault, updatedAt: now } },
      );
      const updated = await addresses.findOne({ _id: existing._id });
      return Response.json({ address: addressDto(updated as Record<string, unknown>) });
    });
  })(request);
}

export async function DELETE(request: Request, context: RouteContext): Promise<Response> {
  const { id } = await context.params;
  return withAuthorization(async (user, authorizedRequest) =>
    withDb(async (db) => {
      const isArabic = authorizedRequest.headers.get("accept-language")?.toLowerCase().startsWith("ar") ?? false;
      const addresses = db.collection("customer_addresses");
      const existing = await addresses.findOne({ _id: (await databaseId(id)) as never, userId: user.id });
      if (!existing) {
        return Response.json({ error: isArabic ? "العنوان غير موجود." : "Address not found." }, { status: 404 });
      }
      await addresses.deleteOne({ _id: existing._id, userId: user.id });
      if (existing.isDefault) {
        const replacement = await addresses.find({ userId: user.id }).sort({ updatedAt: -1 }).limit(1).next();
        if (replacement) {
          await addresses.updateOne(
            { _id: replacement._id },
            { $set: { isDefault: true, updatedAt: new Date() } },
          );
        }
      }
      return Response.json({ ok: true });
    }),
  )(request);
}
