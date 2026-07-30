"use client";

import { useState } from "react";
import Link from "next/link";
import { KeyRound, MailCheck } from "lucide-react";
import { requestPasswordReset, resetPassword } from "@/app/lib/auth-client";
import type { Locale } from "@/app/lib/catalog";

const COPY = {
  ar: {
    forgotTitle: "استعادة كلمة المرور",
    forgotLead: "أدخل بريدك الإلكتروني وسنرسل لك رابطًا لاختيار كلمة مرور جديدة.",
    email: "البريد الإلكتروني",
    sendLink: "أرسل الرابط",
    working: "جارٍ الإرسال…",
    // Intentionally the same answer whether or not the email is registered.
    sentNotice: "إن كان هذا البريد مسجّلًا لدينا فستصلك رسالة خلال دقائق. تحقّق من مجلد الرسائل غير المرغوب فيها أيضًا.",
    backToLogin: "العودة لتسجيل الدخول",
    resetTitle: "كلمة مرور جديدة",
    resetLead: "اختر كلمة مرور جديدة لحسابك.",
    password: "كلمة المرور الجديدة",
    confirm: "تأكيد كلمة المرور",
    save: "حفظ كلمة المرور",
    saving: "جارٍ الحفظ…",
    done: "تم تغيير كلمة المرور. يمكنك تسجيل الدخول الآن.",
    signIn: "تسجيل الدخول",
    errMismatch: "كلمتا المرور غير متطابقتين.",
    errShort: "كلمة المرور يجب ألا تقل عن ٨ أحرف.",
    errNoToken: "الرابط غير صالح أو منتهي الصلاحية. اطلب رابطًا جديدًا.",
    errGeneric: "تعذّر إتمام العملية. حاول مرة أخرى.",
    requestNew: "اطلب رابطًا جديدًا",
  },
  en: {
    forgotTitle: "Reset your password",
    forgotLead: "Enter your email and we will send a link to choose a new password.",
    email: "Email",
    sendLink: "Send the link",
    working: "Sending…",
    sentNotice: "If that email is registered, a message is on its way. Check your spam folder too.",
    backToLogin: "Back to sign in",
    resetTitle: "New password",
    resetLead: "Choose a new password for your account.",
    password: "New password",
    confirm: "Confirm password",
    save: "Save password",
    saving: "Saving…",
    done: "Your password has been changed. You can sign in now.",
    signIn: "Sign in",
    errMismatch: "The two passwords do not match.",
    errShort: "Password must be at least 8 characters.",
    errNoToken: "That link is invalid or has expired. Request a new one.",
    errGeneric: "That did not go through. Please try again.",
    requestNew: "Request a new link",
  },
} as const;

export function ForgotPasswordForm({
  locale,
  emailDeliveryConfigured,
}: {
  locale: Locale;
  emailDeliveryConfigured: boolean;
}) {
  const t = COPY[locale];
  const emailConfigurationError = locale === "ar"
    ? "إرسال البريد غير مهيأ على localhost. أضف RESEND_API_KEY إلى ملف .env.local ثم أعد تشغيل الخادم."
    : "Email delivery is not configured on localhost. Add RESEND_API_KEY to .env.local, then restart the server.";
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    await requestPasswordReset({
      email: email.trim(),
      redirectTo: `/${locale}/reset-password`,
    });
    setBusy(false);
    // Always the same outcome. Reporting "no such account" here would turn this form into an
    // account-enumeration oracle.
    setSent(true);
  }

  if (sent) {
    return (
      <div className="auth-card">
        <p className="eyebrow"><MailCheck size={15} /> {t.forgotTitle}</p>
        <h1>{t.forgotTitle}</h1>
        <p className="form-notice" role="status">{t.sentNotice}</p>
        <p className="auth-alt"><Link href={`/${locale}/login`}>{t.backToLogin}</Link></p>
      </div>
    );
  }

  return (
    <form className="auth-card" onSubmit={submit} noValidate>
      <p className="eyebrow"><KeyRound size={15} /> {t.forgotTitle}</p>
      <h1>{t.forgotTitle}</h1>
      <p className="auth-lead">{t.forgotLead}</p>
      <div className="form-grid">
        <label htmlFor="email">
          <span>{t.email}</span>
          <input id="email" name="email" type="email" dir="ltr" required autoComplete="email"
                 value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
      </div>
      {!emailDeliveryConfigured && (
        <p className="form-error" role="alert">{emailConfigurationError}</p>
      )}
      <button className="primary-button full-width" type="submit" disabled={busy || !emailDeliveryConfigured}>
        {busy ? t.working : t.sendLink}
      </button>
      <p className="auth-alt"><Link href={`/${locale}/login`}>{t.backToLogin}</Link></p>
    </form>
  );
}

export function ResetPasswordForm({ locale, token }: { locale: Locale; token: string | null }) {
  const t = COPY[locale];
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!token) return setError(t.errNoToken);
    if (password !== confirm) return setError(t.errMismatch);
    if (password.length < 8) return setError(t.errShort);

    setBusy(true);
    const { error: authError } = await resetPassword({ newPassword: password, token });
    setBusy(false);
    if (authError) return setError(/invalid|expired/i.test(authError.message) ? t.errNoToken : t.errGeneric);
    setDone(true);
  }

  if (done) {
    return (
      <div className="auth-card">
        <p className="eyebrow"><MailCheck size={15} /> {t.resetTitle}</p>
        <h1>{t.resetTitle}</h1>
        <p className="form-notice" role="status">{t.done}</p>
        <p className="auth-alt"><Link href={`/${locale}/login`}>{t.signIn}</Link></p>
      </div>
    );
  }

  return (
    <form className="auth-card" onSubmit={submit} noValidate>
      <p className="eyebrow"><KeyRound size={15} /> {t.resetTitle}</p>
      <h1>{t.resetTitle}</h1>
      <p className="auth-lead">{t.resetLead}</p>
      <div className="form-grid">
        <label htmlFor="password">
          <span>{t.password}</span>
          <input id="password" name="password" type="password" required autoComplete="new-password"
                 value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label htmlFor="confirm">
          <span>{t.confirm}</span>
          <input id="confirm" name="confirm" type="password" required autoComplete="new-password"
                 value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button full-width" type="submit" disabled={busy || !token}>
        {busy ? t.saving : t.save}
      </button>
      {!token && <p className="auth-alt"><Link href={`/${locale}/forgot-password`}>{t.requestNew}</Link></p>}
    </form>
  );
}
