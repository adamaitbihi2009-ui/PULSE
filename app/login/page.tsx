"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useLanguage } from "@/lib/i18n";

const translations = {
  fr: {
    title: "Bienvenue sur PULSE",
    subtitle: "Connectez-vous à votre espace",
    email: "Adresse email",
    password: "Mot de passe",
    forgot: "Mot de passe oublié ?",
    login: "Se connecter",
    loading: "Connexion en cours...",
    noAccount: "Vous n'avez pas de compte ?",
    signup: "Créer un compte",
    show: "Afficher",
    hide: "Masquer",
    home: "Accueil",
    error: "Veuillez remplir tous les champs.",
    invalid: "Email ou mot de passe incorrect.",
    unconfirmed: "Veuillez confirmer votre adresse email avant de vous connecter.",
    success: "Connexion réussie !",
    general: "Une erreur est survenue. Réessayez."
  },
  en: {
    title: "Welcome to PULSE",
    subtitle: "Sign in to your account",
    email: "Email address",
    password: "Password",
    forgot: "Forgot password?",
    login: "Sign in",
    loading: "Signing in...",
    noAccount: "Don't have an account?",
    signup: "Create an account",
    show: "Show",
    hide: "Hide",
    home: "Home",
    error: "Please fill in all fields.",
    invalid: "Incorrect email or password.",
    unconfirmed: "Please confirm your email before signing in.",
    success: "Login successful!",
    general: "An error occurred. Please try again."
  },
  ar: {
    title: "مرحبا بك في PULSE",
    subtitle: "سجل الدخول إلى حسابك",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    forgot: "نسيت كلمة المرور؟",
    login: "تسجيل الدخول",
    loading: "جار تسجيل الدخول...",
    noAccount: "ليس لديك حساب؟",
    signup: "إنشاء حساب",
    show: "إظهار",
    hide: "إخفاء",
    home: "الرئيسية",
    error: "يرجى ملء جميع الخانات.",
    invalid: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    unconfirmed: "يرجى تأكيد بريدك الإلكتروني قبل تسجيل الدخول.",
    success: "تم تسجيل الدخول بنجاح!",
    general: "حدث خطأ. حاول مرة أخرى."
  }
};

export default function LoginPage() {
  const router = useRouter();
  const { language: lang, setLanguage: setLang } = useLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"error" | "success">("error");
  const [loading, setLoading] = useState(false);

  const t = translations[lang];

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");

    if (!email.trim() || !password.trim()) {
      setMessage(t.error);
      setMessageType("error");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: password
      });

      if (error) {
        if (error.message.toLowerCase().includes("email not confirmed")) {
          setMessage(t.unconfirmed);
        } else if (
          error.message.toLowerCase().includes("invalid login credentials")
        ) {
          setMessage(t.invalid);
        } else {
          setMessage(t.general);
        }

        setMessageType("error");
        return;
      }

      router.replace("/dashboard");

    } catch {
      setMessage(t.general);
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="min-h-screen bg-[#080d1c] text-white flex items-center justify-center px-5 py-10"
    >
      <div className="w-full max-w-md">

        <div className="flex justify-between items-center mb-10">
          <Link href="/" className="text-2xl font-bold text-purple-400">
            PULSE
          </Link>

          <select
            value={lang}
            onChange={(e) =>
              setLang(e.target.value as "fr" | "en" | "ar")
            }
            className="bg-[#151d33] border border-gray-700 rounded-lg px-3 py-2 text-white outline-none"
            aria-label="Choose language"
          >
            <option value="fr">FR</option>
            <option value="en">EN</option>
            <option value="ar">AR</option>
          </select>
        </div>

        <div className="bg-[#111a30] border border-gray-800 rounded-3xl p-8 shadow-2xl">

          <div className="text-center mb-8">
            <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-purple-600/20 flex items-center justify-center">
              <span className="text-3xl">⚡</span>
            </div>

            <h1 className="text-3xl font-bold mb-3">
              {t.title}
            </h1>

            <p className="text-gray-400">
              {t.subtitle}
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">

            <div>
              <label htmlFor="login-email" className="block text-sm text-gray-300 mb-2">
                {t.email}
              </label>

              <input
                type="email"
                id="login-email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@email.com"
                autoComplete="email"
                className="w-full bg-[#080d1c] border border-gray-700 rounded-xl px-4 py-3 outline-none focus:border-purple-500 transition"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm text-gray-300 mb-2">
                {t.password}
              </label>

              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  id="login-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="w-full bg-[#080d1c] border border-gray-700 rounded-xl px-4 pl-20 py-3 outline-none focus:border-purple-500 transition"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={`absolute top-1/2 -translate-y-1/2 text-purple-400 text-sm ${
                    lang === "ar" ? "left-3" : "right-3"
                  }`}
                >
                  {showPassword ? t.hide : t.show}
                </button>
              </div>
              <div className="mt-2 text-end">
                <Link href="/forgot-password" className="text-sm text-purple-300 hover:text-purple-200">
                  {t.forgot}
                </Link>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-purple-600 hover:bg-purple-700 disabled:opacity-50 rounded-xl py-3 font-semibold transition"
            >
              {loading ? t.loading : t.login}
            </button>

            {message && (
              <p
                role={messageType === "error" ? "alert" : "status"}
                aria-live={messageType === "error" ? "assertive" : "polite"}
                className={`text-sm text-center ${
                  messageType === "success"
                    ? "text-green-400"
                    : "text-red-400"
                }`}
              >
                {message}
              </p>
            )}

          </form>

          <div className="mt-7 text-center text-sm text-gray-400">
            {t.noAccount}{" "}
            <Link
              href="/register"
              className="text-purple-400 hover:text-purple-300 font-semibold"
            >
              {t.signup}
            </Link>
          </div>

        </div>

        <div className="text-center mt-6">
          <Link href="/" className="text-gray-500 hover:text-purple-400 text-sm">
            ← {t.home}
          </Link>
        </div>

      </div>
    </main>
  );
}
