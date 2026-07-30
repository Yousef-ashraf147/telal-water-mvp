import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/app/components/password-forms";
import { normalizeLocale } from "@/app/lib/catalog";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const isArabic = normalizeLocale(locale) === "ar";
  return { title: { absolute: isArabic ? "استعادة كلمة المرور | مياه تلال" : "Reset password | Telal Water" } };
}

export default async function ForgotPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return (
    <section className="auth-page">
      <ForgotPasswordForm
        locale={normalizeLocale(locale)}
        emailDeliveryConfigured={import.meta.env.PROD || Boolean(process.env.RESEND_API_KEY)}
      />
    </section>
  );
}
