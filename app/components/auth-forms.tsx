"use client";

import { useState } from "react";
import Link from "next/link";
import { LogIn, UserPlus } from "lucide-react";
import { signIn, signUp } from "@/app/lib/auth-client";
import { RouteTransition } from "@/app/components/route-transition";
import { isValidSaudiMobile, normalizeSaudiPhone } from "@/app/lib/order-validation";
import type { Locale } from "@/app/lib/catalog";

const COPY = {
  ar: {
    loginTitle: "تسجيل الدخول",
    loginLead: "ادخل إلى حسابك لمتابعة طلباتك وعناوينك المحفوظة.",
    signupTitle: "إنشاء حساب",
    signupLead: "احفظ بياناتك مرة واحدة وتابع كل طلباتك في مكان واحد.",
    name: "الاسم الكامل",
    email: "البريد الإلكتروني",
    phone: "رقم الجوال",
    password: "كلمة المرور",
    confirm: "تأكيد كلمة المرور",
    login: "تسجيل الدخول",
    signup: "إنشاء الحساب",
    working: "جارٍ المعالجة…",
    noAccount: "ليس لديك حساب؟",
    haveAccount: "لديك حساب بالفعل؟",
    createOne: "أنشئ حسابًا",
    signInInstead: "سجّل الدخول",
    guestNote: "يمكنك الطلب بدون حساب أيضًا.",
    forgot: "نسيت كلمة المرور؟",
    redirecting: "جارٍ فتح حسابك…",
    errBadCredentials: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    errMismatch: "كلمتا المرور غير متطابقتين.",
    errShort: "كلمة المرور يجب ألا تقل عن ٨ أحرف.",
    errPhone: "أدخل رقم جوال سعودي صحيح.",
    errGeneric: "تعذّر إتمام الطلب. حاول مرة أخرى.",
    errTooMany: "محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.",
    alreadyRegistered: "هذا البريد الإلكتروني مسجّل لدينا بالفعل.",
    signupMaybeExists: "إن كان لديك حساب بهذا البريد فسجّل الدخول، وإلا فأعد المحاولة.",
  },
  en: {
    loginTitle: "Sign in",
    loginLead: "Access your account to track orders and saved addresses.",
    signupTitle: "Create an account",
    signupLead: "Save your details once and keep every order in one place.",
    name: "Full name",
    email: "Email",
    phone: "Mobile number",
    password: "Password",
    confirm: "Confirm password",
    login: "Sign in",
    signup: "Create account",
    working: "Working…",
    noAccount: "No account yet?",
    haveAccount: "Already have an account?",
    createOne: "Create one",
    signInInstead: "Sign in",
    guestNote: "You can also order as a guest.",
    forgot: "Forgot your password?",
    redirecting: "Opening your account…",
    errBadCredentials: "That email or password is not correct.",
    errMismatch: "The two passwords do not match.",
    errShort: "Password must be at least 8 characters.",
    errPhone: "Enter a valid Saudi mobile number.",
    errGeneric: "That did not go through. Please try again.",
    errTooMany: "Too many attempts. Wait a moment and try again.",
    alreadyRegistered: "An account with this email already exists.",
    signupMaybeExists: "If you already have an account with this email, sign in instead.",
  },
} as const;

function Field({
  id, label, type = "text", value, onChange, autoComplete, required = true, dir,
}: {
  id: string; label: string; type?: string; value: string;
  onChange: (v: string) => void; autoComplete?: string; required?: boolean; dir?: "ltr";
}) {
  return (
    <label htmlFor={id}>
      <span>{label}</span>
      <input
        id={id}
        name={id}
        type={type}
        value={value}
        dir={dir}
        required={required}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function LoginForm({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    const { error: authError } = await signIn.email({ email: email.trim(), password });
    setBusy(false);
    // Deliberately generic: never reveal whether the email exists.
    if (authError) return setError(t.errBadCredentials);
    // A full document load, not router.push(): router.refresh() straight after push cancels the
    // navigation, and the server components need a fresh request to see the session cookie.
    // Paint the overlay first so the wait is never a frozen, unexplained page.
    setRedirecting(true);
    window.location.assign(`/${locale}/account`);
  }

  return (
    <>
    {redirecting && <RouteTransition label={t.redirecting} />}
    <form className="auth-card" onSubmit={submit} noValidate>
      <p className="eyebrow"><LogIn size={15} /> {t.loginTitle}</p>
      <h1>{t.loginTitle}</h1>
      <p className="auth-lead">{t.loginLead}</p>
      <div className="form-grid">
        <Field id="email" label={t.email} type="email" value={email} onChange={setEmail} autoComplete="email" dir="ltr" />
        <Field id="password" label={t.password} type="password" value={password} onChange={setPassword} autoComplete="current-password" />
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button full-width" type="submit" disabled={busy}>
        {busy ? t.working : t.login}
      </button>
      <p className="auth-alt">
        <Link href={`/${locale}/forgot-password`}>{t.forgot}</Link>
      </p>
      <p className="auth-alt">
        {t.noAccount} <Link href={`/${locale}/signup`}>{t.createOne}</Link>
      </p>
      <p className="auth-note">{t.guestNote}</p>
    </form>
    </>
  );
}

export function SignupForm({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (password !== confirm) return setError(t.errMismatch);
    if (password.length < 8) return setError(t.errShort);
    if (!isValidSaudiMobile(phone)) return setError(t.errPhone);

    setBusy(true);
    // `role` is not sent, and would be ignored if it were: the server declares it input:false.
    const { error: authError } = await signUp.email({
      name: name.trim(),
      email: email.trim(),
      password,
      phone: normalizeSaudiPhone(phone),
      locale,
    });
    setBusy(false);

    if (authError) {
      // Better Auth answers a duplicate email with 422 USER_ALREADY_EXISTS. Say so plainly and
      // offer the way forward instead of a generic failure the person can only retry.
      const exists =
        authError.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" ||
        /already exists/i.test(authError.message);
      if (exists) return setNotice(t.alreadyRegistered);
      if (authError.status === 429) return setError(t.errTooMany);
      return setError(t.errGeneric);
    }

    // A signup for an already-registered email resolves without error so the endpoint cannot
    // be used to enumerate accounts - but no session is created. Detect that and point the
    // person at sign-in rather than claiming success.
    const session = (await fetch("/api/auth/get-session")
      .then((r) => r.json())
      .catch(() => null)) as { user?: { id: string } } | null;
    if (!session?.user) return setNotice(t.signupMaybeExists);

    setRedirecting(true);
    window.location.assign(`/${locale}/account`);
  }

  return (
    <>
    {redirecting && <RouteTransition label={t.redirecting} />}
    <form className="auth-card" onSubmit={submit} noValidate>
      <p className="eyebrow"><UserPlus size={15} /> {t.signupTitle}</p>
      <h1>{t.signupTitle}</h1>
      <p className="auth-lead">{t.signupLead}</p>
      <div className="form-grid">
        <Field id="name" label={t.name} value={name} onChange={setName} autoComplete="name" />
        <Field id="email" label={t.email} type="email" value={email} onChange={setEmail} autoComplete="email" dir="ltr" />
        <Field id="phone" label={t.phone} type="tel" value={phone} onChange={setPhone} autoComplete="tel" dir="ltr" />
        <Field id="password" label={t.password} type="password" value={password} onChange={setPassword} autoComplete="new-password" />
        <Field id="confirm" label={t.confirm} type="password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-notice" role="status">{notice} <Link href={`/${locale}/login`}>{t.signInInstead}</Link></p>}
      <button className="primary-button full-width" type="submit" disabled={busy}>
        {busy ? t.working : t.signup}
      </button>
      <p className="auth-alt">
        {t.haveAccount} <Link href={`/${locale}/login`}>{t.signInInstead}</Link>
      </p>
    </form>
    </>
  );
}
