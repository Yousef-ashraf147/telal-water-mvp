import type { Metadata } from "next";
import { SignupForm } from "@/app/components/auth-forms";
import { normalizeLocale } from "@/app/lib/catalog";
import { getTurnstileSiteKey } from "@/app/lib/turnstile";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const isArabic = normalizeLocale(locale) === "ar";
  return { title: { absolute: isArabic ? "إنشاء حساب | مياه تلال" : "Create account | Telal Water" } };
}

export default async function SignupPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return (
    <section className="auth-page">
      <SignupForm
        locale={normalizeLocale(locale)}
        turnstileSiteKey={getTurnstileSiteKey()}
        turnstileRequired={import.meta.env.PROD}
        requiresEmailVerification={String(process.env.REQUIRE_EMAIL_VERIFICATION) === "true"}
      />
    </section>
  );
}
