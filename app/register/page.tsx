
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";
import { isValidMassarCode, normalizeMassarCode } from "@/lib/massar";

const translations = {
  fr: {
    badge: "ESPACE ÉTUDIANT",
    title: "Rejoignez PULSE.",
    subtitle: "Votre classe, vos idées, votre voix.",
    firstName: "Prénom",
    lastName: "Nom",
    massar: "Code Massar",
    email: "Adresse e-mail",
    password: "Mot de passe",
    confirm: "Confirmer le mot de passe",
    placeholderFirst: "Votre prénom",
    placeholderLast: "Votre nom",
    placeholderMassar: "Votre code Massar",
    placeholderEmail: "exemple@gmail.com",
    placeholderPassword: "Minimum 8 caractères",
    show: "Afficher",
    hide: "Masquer",
    button: "Créer mon compte",
    terms: "En créant un compte, vous acceptez nos conditions d'utilisation.",
    login: "Vous avez déjà un compte ?",
    loginLink: "Se connecter",
    passwordError: "Les mots de passe ne correspondent pas.",
    required: "Veuillez remplir tous les champs.",
    shortPassword: "Le mot de passe doit contenir au moins 8 caractères.",
    massarInvalid: "Le Code Massar doit contenir 5 à 16 lettres ou chiffres.",
    success: "Compte créé. Après confirmation de l’e-mail, enregistrez votre Code Massar depuis votre profil.",
    successNoConfirmation: "Votre compte a été créé et votre Code Massar a été enregistré.",
    massarUnsaved: "Compte créé, mais le Code Massar n’a pas pu être enregistré. Ajoutez-le depuis votre profil après connexion.",
    emailError: "Adresse e-mail invalide.",
    duplicate: "Cette adresse e-mail ou ce Code Massar est déjà utilisé.",
    massarTaken: "Ce Code Massar est déjà utilisé. Le compte a été créé ; enregistrez un autre code depuis votre profil.",
    genericError: "Une erreur est survenue. Veuillez réessayer.",
    features: ["Vote en direct", "Apprentissage à distance", "Une classe connectée"],
  },
  en: {
    badge: "STUDENT SPACE",
    title: "Join PULSE.",
    subtitle: "Your class, your ideas, your voice.",
    firstName: "First name",
    lastName: "Last name",
    massar: "Massar Code",
    email: "Email address",
    password: "Password",
    confirm: "Confirm password",
    placeholderFirst: "Your first name",
    placeholderLast: "Your last name",
    placeholderMassar: "Your Massar code",
    placeholderEmail: "example@gmail.com",
    placeholderPassword: "Minimum 8 characters",
    show: "Show",
    hide: "Hide",
    button: "Create my account",
    terms: "By creating an account, you agree to our terms of use.",
    login: "Already have an account?",
    loginLink: "Log in",
    passwordError: "Passwords do not match.",
    required: "Please fill in all fields.",
    shortPassword: "Password must contain at least 8 characters.",
    massarInvalid: "A Massar code must contain 5 to 16 letters or digits.",
    success: "Account created. After you confirm your email, save your Massar code from your profile.",
    successNoConfirmation: "Your account was created and your Massar code was saved.",
    massarUnsaved: "Account created, but the Massar code could not be saved. Add it from your profile after you sign in.",
    emailError: "Invalid email address.",
    duplicate: "This email address or Massar Code is already in use.",
    massarTaken: "This Massar code is already in use. The account was created; save a different code from your profile.",
    genericError: "An error occurred. Please try again.",
    features: ["Live voting", "Distance learning", "One connected classroom"],
  },
  ar: {
    badge: "فضاء التلاميذ",
    title: "انضم إلى PULSE.",
    subtitle: "قسمك، أفكارك، وصوتك.",
    firstName: "الاسم الشخصي",
    lastName: "الاسم العائلي",
    massar: "رمز مسار",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    confirm: "تأكيد كلمة المرور",
    placeholderFirst: "الاسم الشخصي",
    placeholderLast: "الاسم العائلي",
    placeholderMassar: "أدخل رمز مسار",
    placeholderEmail: "example@gmail.com",
    placeholderPassword: "8 أحرف على الأقل",
    show: "إظهار",
    hide: "إخفاء",
    button: "إنشاء حسابي",
    terms: "بإنشاء حساب، فإنك توافق على شروط الاستخدام.",
    login: "لديك حساب بالفعل؟",
    loginLink: "تسجيل الدخول",
    passwordError: "كلمتا المرور غير متطابقتين.",
    required: "يرجى ملء جميع الخانات.",
    shortPassword: "يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.",
    massarInvalid: "يجب أن يتكوّن رمز مسار من 5 إلى 16 حرفًا أو رقمًا.",
    success: "تم إنشاء الحساب. بعد تأكيد البريد، احفظ رمز مسار من ملفك الشخصي.",
    successNoConfirmation: "تم إنشاء الحساب وحفظ رمز مسار.",
    massarUnsaved: "تم إنشاء الحساب، لكن تعذّر حفظ رمز مسار. أضفه من ملفك الشخصي بعد تسجيل الدخول.",
    emailError: "البريد الإلكتروني غير صالح.",
    duplicate: "هذا البريد الإلكتروني أو رمز مسار مستعمل بالفعل.",
    massarTaken: "رمز مسار مستعمل بالفعل. تم إنشاء الحساب؛ احفظ رمزًا آخر من ملفك الشخصي.",
    genericError: "حدث خطأ. المرجو المحاولة مرة أخرى.",
    features: ["تصويت مباشر", "تعلم عن بعد", "قسم متصل"],
  },
};

export default function RegisterPage() {
  const { language, setLanguage } = useLanguage();
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"error" | "success">("error");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const t = translations[language];
  const isArabic = language === "ar";

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (isLoading) return;

    setMessage("");

    const form = e.currentTarget;
    const data = new FormData(form);

    const firstName = data.get("firstName")?.toString().trim() ?? "";
    const lastName = data.get("lastName")?.toString().trim() ?? "";
    const massar = data.get("massar")?.toString().trim() ?? "";
    const email = data.get("email")?.toString().trim().toLowerCase() ?? "";
    const password = data.get("password")?.toString() ?? "";
    const confirm = data.get("confirm")?.toString() ?? "";

    if (!firstName || !lastName || !massar || !email || !password || !confirm) {
      setMessageType("error");
      setMessage(t.required);
      return;
    }

    if (password !== confirm) {
      setMessageType("error");
      setMessage(t.passwordError);
      return;
    }

    if (password.length < 8) {
      setMessageType("error");
      setMessage(t.shortPassword);
      return;
    }

    if (!isValidMassarCode(massar)) {
      setMessageType("error");
      setMessage(t.massarInvalid);
      return;
    }

    setIsLoading(true);

    try {
      const { data: result, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            first_name: firstName,
            last_name: lastName,
          },
        },
      });

      if (error) {
        const errorText = error.message.toLowerCase();

        if (
          errorText.includes("already registered") ||
          errorText.includes("already been registered") ||
          errorText.includes("user already exists") ||
          errorText.includes("duplicate key")
        ) {
          throw new Error("DUPLICATE");
        }

        if (errorText.includes("invalid email")) {
          throw new Error("EMAIL");
        }

        throw error;
      }

      if (!result.user) {
        throw new Error("UNKNOWN");
      }

      if (!result.session) {
        setMessageType("success");
        setMessage(t.success);
      } else {
        const { error: massarError } = await supabase.rpc("set_own_massar_code", {
          target_code: normalizeMassarCode(massar),
        });
        setMessageType(massarError ? "error" : "success");
        setMessage(massarError
          ? massarError.message.toLowerCase().includes("already in use") ? t.massarTaken : t.massarUnsaved
          : t.successNoConfirmation);
      }

      form.reset();
      setShowPassword(false);
      setShowConfirm(false);
    } catch (error) {
      setMessageType("error");

      if (error instanceof Error && error.message === "DUPLICATE") {
        setMessage(t.duplicate);
      } else if (error instanceof Error && error.message === "EMAIL") {
        setMessage(t.emailError);
      } else {
        setMessage(t.genericError);
      }
    } finally {
      setIsLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-white/10 bg-[#111827] px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-gray-600 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20";

  const labelClass = "mb-2 block text-sm font-medium text-gray-300";

  const passwordWrapperClass = "relative";

  const passwordButtonClass = `absolute top-1/2 -translate-y-1/2 text-xs font-semibold text-violet-400 hover:text-violet-300 ${
    isArabic ? "left-4" : "right-4"
  }`;

  return (
    <main
      dir={isArabic ? "rtl" : "ltr"}
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#080d1a] px-4 py-10 text-white"
    >
      <div className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-violet-600/20 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-blue-600/20 blur-[120px]" />

      <div className="relative z-10 grid w-full max-w-6xl overflow-hidden rounded-3xl border border-white/10 bg-[#101827]/90 shadow-2xl shadow-black/40 lg:grid-cols-2">
        <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-violet-950 via-[#24145a] to-[#111b45] p-12 lg:flex">
          <div className="absolute -right-24 top-36 h-72 w-72 rounded-full border border-white/10" />
          <div className="absolute -right-12 top-48 h-48 w-48 rounded-full border border-white/10" />

          <Link href="/" className="relative text-3xl font-black tracking-tight">
            PULSE<span className="text-violet-400">.</span>
          </Link>

          <div className="relative my-16">
            <div className="mb-6 inline-flex rounded-full border border-violet-300/20 bg-violet-400/10 px-4 py-2 text-xs font-semibold tracking-widest text-violet-200">
              {t.badge}
            </div>

            <h1 className="mb-5 text-5xl font-black leading-tight">{t.title}</h1>

            <p className="max-w-sm text-lg leading-8 text-violet-100/70">
              {t.subtitle}
            </p>

            <div className="mt-12 space-y-5">
              {t.features.map((feature, index) => (
                <div key={feature} className="flex items-center gap-4">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-sm font-bold text-violet-200">
                    0{index + 1}
                  </div>
                  <span className="text-sm text-white/80">{feature}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="relative text-xs text-white/40">
            © 2026 PULSE. All rights reserved.
          </p>
        </section>

        <section className="p-6 sm:p-10 lg:p-12">
          <div className="mb-8 flex items-center justify-between">
            <Link href="/" className="text-2xl font-black tracking-tight lg:hidden">
              PULSE<span className="text-violet-400">.</span>
            </Link>

            <div className="ml-auto flex gap-1 rounded-xl border border-white/10 bg-[#080d1a] p-1">
              {(["fr", "en", "ar"] as Language[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => {
                    setLanguage(lang);
                    setMessage("");
                  }}
                  className={`rounded-lg px-3 py-2 text-xs font-bold uppercase transition ${
                    language === lang
                      ? "bg-violet-600 text-white"
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-8">
            <p className="mb-3 text-xs font-bold tracking-[0.2em] text-violet-400">
              {t.badge}
            </p>
            <h2 className="text-3xl font-bold tracking-tight">{t.title}</h2>
            <p className="mt-2 text-sm text-gray-400">{t.subtitle}</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="firstName" className={labelClass}>{t.firstName}</label>
                <input
                  id="firstName"
                  name="firstName"
                  required
                  autoComplete="given-name"
                  className={inputClass}
                  placeholder={t.placeholderFirst}
                />
              </div>

              <div>
                <label htmlFor="lastName" className={labelClass}>{t.lastName}</label>
                <input
                  id="lastName"
                  name="lastName"
                  required
                  autoComplete="family-name"
                  className={inputClass}
                  placeholder={t.placeholderLast}
                />
              </div>
            </div>

            <div>
              <label htmlFor="massar" className={labelClass}>{t.massar}</label>
              <input
                id="massar"
                name="massar"
                required
                className={inputClass}
                placeholder={t.placeholderMassar}
              />
            </div>

            <div>
              <label htmlFor="email" className={labelClass}>{t.email}</label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                className={inputClass}
                placeholder={t.placeholderEmail}
              />
            </div>

            <div>
              <label htmlFor="password" className={labelClass}>{t.password}</label>
              <div className={passwordWrapperClass}>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className={`${inputClass} ${isArabic ? "pl-20" : "pr-20"}`}
                  placeholder={t.placeholderPassword}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={passwordButtonClass}
                  aria-label={showPassword ? t.hide : t.show}
                >
                  {showPassword ? t.hide : t.show}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="confirm" className={labelClass}>{t.confirm}</label>
              <div className={passwordWrapperClass}>
                <input
                  id="confirm"
                  name="confirm"
                  type={showConfirm ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className={`${inputClass} ${isArabic ? "pl-20" : "pr-20"}`}
                  placeholder={t.placeholderPassword}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  className={passwordButtonClass}
                  aria-label={showConfirm ? t.hide : t.show}
                >
                  {showConfirm ? t.hide : t.show}
                </button>
              </div>
            </div>

            {message && (
              <div
                role={messageType === "error" ? "alert" : "status"}
                aria-live={messageType === "error" ? "assertive" : "polite"}
                className={`rounded-xl border p-3 text-sm ${
                  messageType === "success"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-red-500/30 bg-red-500/10 text-red-300"
                }`}
              >
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 py-4 text-sm font-bold text-white shadow-lg shadow-violet-900/30 transition hover:-translate-y-0.5 hover:from-violet-500 hover:to-indigo-500 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? "..." : t.button + " →"}
            </button>

            <p className="text-center text-xs leading-6 text-gray-500">{t.terms}</p>
          </form>

          <div className="mt-7 border-t border-white/10 pt-6 text-center text-sm text-gray-400">
            {t.login}{" "}
            <Link
              href="/login"
              className="font-bold text-violet-400 transition hover:text-violet-300"
            >
              {t.loginLink}
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
