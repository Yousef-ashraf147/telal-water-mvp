import type { Metadata } from "next";
import { ResetPasswordForm } from "@/app/components/password-forms";
import { normalizeLocale } from "@/app/lib/catalog";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const isArabic = normalizeLocale(locale) === "ar";
  return { title: { absolute: isArabic ? "كلمة مرور جديدة | مياه تلال" : "New password | Telal Water" } };
}

export default async function ResetPasswordPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const token = Array.isArray(sp.token) ? sp.token[0] : sp.token;
  return (
    <section className="auth-page">
      <ResetPasswordForm locale={normalizeLocale(locale)} token={token ?? null} />
    </section>
  );
}
