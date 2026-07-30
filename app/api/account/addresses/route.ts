import { addressDto, addressInputSchema, MAX_SAVED_ADDRESSES } from "@/app/lib/customer-account";
import { withAuthorization } from "@/app/lib/authz";
import { withDb } from "@/app/lib/mongo";

export const GET = withAuthorization(async (user) =>
  withDb(async (db) => {
    const documents = await db
      .collection("customer_addresses")
      .find({ userId: user.id })
      .sort({ isDefault: -1, updatedAt: -1 })
      .toArray();
    return Response.json({ addresses: documents.map(addressDto) });
  }),
);

export const POST = withAuthorization(async (user, request) => {
  const isArabic = request.headers.get("accept-language")?.toLowerCase().startsWith("ar") ?? false;
  const parsed = addressInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: isArabic ? "أكمل جميع بيانات العنوان وثبّت موقع التوصيل." : "Complete every address field and capture the location." },
      { status: 400 },
    );
  }

  return withDb(async (db) => {
    const addresses = db.collection("customer_addresses");
    const count = await addresses.countDocuments({ userId: user.id });
    if (count >= MAX_SAVED_ADDRESSES) {
      return Response.json(
        { error: isArabic ? `يمكنك حفظ ${MAX_SAVED_ADDRESSES} عناوين كحد أقصى.` : `You can save up to ${MAX_SAVED_ADDRESSES} addresses.` },
        { status: 409 },
      );
    }

    const now = new Date();
    const isDefault = count === 0 || parsed.data.isDefault;
    if (isDefault) {
      await addresses.updateMany({ userId: user.id, isDefault: true }, { $set: { isDefault: false, updatedAt: now } });
    }
    const result = await addresses.insertOne({
      userId: user.id,
      ...parsed.data,
      isDefault,
      createdAt: now,
      updatedAt: now,
    });
    const created = await addresses.findOne({ _id: result.insertedId });
    return Response.json({ address: addressDto(created as Record<string, unknown>) }, { status: 201 });
  });
});
