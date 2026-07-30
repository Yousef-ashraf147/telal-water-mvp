import type { Metadata } from "next";
import { LoginForm } from "@/app/components/auth-forms";
import { normalizeLocale } from "@/app/lib/catalog";
import { getTurnstileSiteKey } from "@/app/lib/turnstile";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const isArabic = normalizeLocale(locale) === "ar";
  return { title: { absolute: isArabic ? "تسجيل الدخول | مياه تلال" : "Sign in | Telal Water" } };
}

export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return (
    <section className="auth-page">
      <LoginForm
        locale={normalizeLocale(locale)}
        turnstileSiteKey={getTurnstileSiteKey()}
        turnstileRequired={import.meta.env.PROD}
      />
    </section>
  );
}
