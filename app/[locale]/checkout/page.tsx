import type { Metadata } from "next";
import { CheckoutPage } from "@/app/components/checkout-page";
import { normalizeLocale } from "@/app/lib/catalog";
import { getTurnstileSiteKey } from "@/app/lib/turnstile";
import { getCurrentSession } from "@/app/lib/authz";
import { withDb } from "@/app/lib/mongo";
import { addressDto, databaseId } from "@/app/lib/customer-account";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: { absolute: normalizeLocale(locale) === "ar" ? "إتمام الطلب | مياه تلال" : "Checkout | Telal Water" } };
}

export default async function CheckoutRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const normalizedLocale = normalizeLocale(locale);
  const session = await getCurrentSession();
  const account = session
    ? await withDb(async (db) => {
        const [profile, addresses] = await Promise.all([
          db.collection("users").findOne(
            { _id: (await databaseId(session.id)) as never },
            { projection: { name: 1, email: 1, phone: 1 } },
          ),
          db.collection("customer_addresses").find({ userId: session.id }).sort({ isDefault: -1, updatedAt: -1 }).toArray(),
        ]);
        return {
          profile: {
            name: String(profile?.name ?? session.name),
            email: String(profile?.email ?? session.email),
            phone: String(profile?.phone ?? session.phone ?? ""),
          },
          addresses: addresses.map((address) => addressDto(address as Record<string, unknown>)),
        };
      })
    : null;
  return (
    <CheckoutPage
      locale={normalizedLocale}
      turnstileSiteKey={getTurnstileSiteKey()}
      turnstileRequired={import.meta.env.PROD}
      customerProfile={account?.profile ?? null}
      savedAddresses={account?.addresses ?? []}
    />
  );
}
