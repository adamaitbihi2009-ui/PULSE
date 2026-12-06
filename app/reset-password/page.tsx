"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";

const copy: Record<Language, {
  title: string;
  description: string;
  password: string;
  confirm: string;
  submit: string;
  saving: string;
  mismatch: string;
  short: string;
  invalid: string;
  error: string;
  success: string;
  login: string;
}> = {
  fr: {
    title: "Choisissez un nouveau mot de passe",
    description: "Utilisez au moins 8 caractères et évitez un mot de passe déjà utilisé ailleurs.",
    password: "Nouveau mot de passe",
    confirm: "Confirmer le mot de passe",
    submit: "Enregistrer le mot de passe",
    saving: "Enregistrement…",
    mismatch: "Les mots de passe ne correspondent pas.",
    short: "Le mot de passe doit contenir au moins 8 caractères.",
    invalid: "Ce lien n’est plus valide. Demandez un nouveau lien de réinitialisation.",
    error: "Impossible de modifier le mot de passe. Demandez un nouveau lien et réessayez.",
    success: "Mot de passe modifié. Vous pouvez maintenant vous connecter.",
    login: "Aller à la connexion",
  },
  en: {
    title: "Choose a new password",
    description: "Use at least 8 characters and avoid reusing a password from another account.",
    password: "New password",
    confirm: "Confirm password",
    submit: "Save password",
    saving: "Saving…",
    mismatch: "The passwords do not match.",
    short: "Password must be at least 8 characters.",
    invalid: "This link is no longer valid. Request a new password reset link.",
    error: "Could not update the password. Request a new link and try again.",
    success: "Password updated. You can now sign in.",
    login: "Go to sign in",
  },
  ar: {
    title: "اختر كلمة مرور جديدة",
    description: "استخدم 8 أحرف على الأقل، وتجنب إعادة استخدام كلمة مرور لحساب آخر.",
    password: "كلمة المرور الجديدة",
    confirm: "تأكيد كلمة المرور",
    submit: "حفظ كلمة المرور",
    saving: "جارٍ الحفظ…",
    mismatch: "كلمتا المرور غير متطابقتين.",
    short: "يجب ألا تقل كلمة المرور عن 8 أحرف.",
    invalid: "انتهت صلاحية الرابط. اطلب رابطًا جديدًا لإعادة التعيين.",
    error: "تعذّر تحديث كلمة المرور. اطلب رابطًا جديدًا ثم أعد المحاولة.",
    success: "تم تحديث كلمة المرور. يمكنك تسجيل الدخول الآن.",
    login: "الانتقال إلى تسجيل الدخول",
  },
};

export default function ResetPasswordPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = copy[language];
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [complete, setComplete] = useState(false);
  const recoveryConfirmed = useRef(false);

  useEffect(() => {
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" && session) {
        recoveryConfirmed.current = true;
        setAuthorized(true);
      }
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active || recoveryConfirmed.current) return;
      setAuthorized(!error && Boolean(data.session));
    }).catch(() => {
      if (active) setAuthorized(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
    // Auth initialization is observed once for this reset link.
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !authorized) return;
    setMessage("");
    if (password.length < 8) { setMessage(t.short); return; }
    if (password !== confirmation) { setMessage(t.mismatch); return; }

    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) { setMessage(t.error); return; }
      setComplete(true);
      setPassword("");
      setConfirmation("");
      await supabase.auth.signOut();
      router.replace("/login");
      router.refresh();
    } catch {
      setMessage(t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main dir={language === "ar" ? "rtl" : "ltr"} className="flex min-h-screen items-center justify-center bg-[#080d1c] px-4 py-10 text-white">
      <section className="w-full max-w-lg rounded-3xl border border-white/10 bg-[#111a30] p-6 shadow-2xl sm:p-9" aria-labelledby="reset-password-title">
        <Link href="/" className="text-xl font-black tracking-tight text-violet-300">PULSE</Link>
        <h1 id="reset-password-title" className="mt-8 text-2xl font-bold sm:text-3xl">{t.title}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">{t.description}</p>
        {authorized === null ? (
          <p role="status" className="mt-7 text-sm text-slate-300">{t.saving}</p>
        ) : !authorized ? (
          <div role="alert" className="mt-7 rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-sm leading-6 text-red-100">
            <p>{t.invalid}</p>
            <Link href="/forgot-password" className="mt-3 inline-flex min-h-10 items-center font-semibold text-violet-200 hover:text-white">{t.login}</Link>
          </div>
        ) : complete ? (
          <div role="status" className="mt-7 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4 text-sm leading-6 text-emerald-100">
            <p>{t.success}</p>
            <Link href="/login" className="mt-3 inline-flex min-h-10 items-center font-semibold text-violet-200 hover:text-white">{t.login}</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-7 space-y-5">
            <div>
              <label htmlFor="new-password" className="mb-2 block text-sm font-medium">{t.password}</label>
              <input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy} className="min-h-12 w-full rounded-xl border border-white/10 bg-[#080d1c] px-4 py-3 text-sm outline-none focus:border-violet-400 disabled:opacity-60" />
            </div>
            <div>
              <label htmlFor="confirm-password" className="mb-2 block text-sm font-medium">{t.confirm}</label>
              <input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={busy} className="min-h-12 w-full rounded-xl border border-white/10 bg-[#080d1c] px-4 py-3 text-sm outline-none focus:border-violet-400 disabled:opacity-60" />
            </div>
            {message && <p role="alert" aria-live="assertive" className="rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-sm text-red-100">{message}</p>}
            <button type="submit" disabled={busy} className="min-h-12 w-full rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold transition hover:bg-violet-500 disabled:cursor-wait disabled:opacity-60">{busy ? t.saving : t.submit}</button>
          </form>
        )}
      </section>
    </main>
  );
}
