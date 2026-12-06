"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";

const copy: Record<Language, {
  title: string;
  description: string;
  email: string;
  send: string;
  sending: string;
  sent: string;
  error: string;
  back: string;
}> = {
  fr: {
    title: "Réinitialiser votre mot de passe",
    description: "Saisissez l’adresse e-mail de votre compte. Si elle est enregistrée, vous recevrez un lien de réinitialisation.",
    email: "Adresse e-mail",
    send: "Envoyer le lien",
    sending: "Envoi…",
    sent: "Si cette adresse correspond à un compte, un lien de réinitialisation a été envoyé.",
    error: "Impossible d’envoyer le lien. Réessayez ou contactez l’administrateur.",
    back: "Retour à la connexion",
  },
  en: {
    title: "Reset your password",
    description: "Enter your account email. If it matches an account, you’ll receive a reset link.",
    email: "Email address",
    send: "Send reset link",
    sending: "Sending…",
    sent: "If this email matches an account, a password reset link has been sent.",
    error: "Could not send the link. Try again or contact the administrator.",
    back: "Back to sign in",
  },
  ar: {
    title: "إعادة تعيين كلمة المرور",
    description: "أدخل البريد الإلكتروني لحسابك. إذا كان مرتبطًا بحساب، فستصلك رسالة لإعادة التعيين.",
    email: "البريد الإلكتروني",
    send: "إرسال رابط إعادة التعيين",
    sending: "جارٍ الإرسال…",
    sent: "إذا كان هذا البريد مرتبطًا بحساب، فقد تم إرسال رابط إعادة التعيين.",
    error: "تعذّر إرسال الرابط. أعد المحاولة أو تواصل مع المسؤول.",
    back: "العودة إلى تسجيل الدخول",
  },
};

export default function ForgotPasswordPage() {
  const { language } = useLanguage();
  const t = copy[language];
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"idle" | "sent" | "error">("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setStatus("idle");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      setStatus(error ? "error" : "sent");
    } catch {
      setStatus("error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main dir={language === "ar" ? "rtl" : "ltr"} className="flex min-h-screen items-center justify-center bg-[#080d1c] px-4 py-10 text-white">
      <section className="w-full max-w-lg rounded-3xl border border-white/10 bg-[#111a30] p-6 shadow-2xl sm:p-9" aria-labelledby="reset-request-title">
        <Link href="/" className="text-xl font-black tracking-tight text-violet-300">PULSE</Link>
        <h1 id="reset-request-title" className="mt-8 text-2xl font-bold sm:text-3xl">{t.title}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-400">{t.description}</p>
        <form onSubmit={submit} className="mt-7 space-y-5">
          <div>
            <label htmlFor="reset-email" className="mb-2 block text-sm font-medium">{t.email}</label>
            <input id="reset-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} disabled={busy} className="min-h-12 w-full rounded-xl border border-white/10 bg-[#080d1c] px-4 py-3 text-sm outline-none focus:border-violet-400 disabled:opacity-60" />
          </div>
          <button type="submit" disabled={busy} className="min-h-12 w-full rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold transition hover:bg-violet-500 disabled:cursor-wait disabled:opacity-60">{busy ? t.sending : t.send}</button>
          {status !== "idle" && <p role={status === "error" ? "alert" : "status"} aria-live={status === "error" ? "assertive" : "polite"} className={`rounded-xl border p-4 text-sm leading-6 ${status === "error" ? "border-red-400/20 bg-red-400/5 text-red-100" : "border-emerald-400/20 bg-emerald-400/5 text-emerald-100"}`}>{status === "sent" ? t.sent : t.error}</p>}
        </form>
        <Link href="/login" className="mt-6 inline-flex min-h-10 items-center text-sm font-medium text-violet-300 hover:text-white">← {t.back}</Link>
      </section>
    </main>
  );
}
