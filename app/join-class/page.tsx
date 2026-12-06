
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";

const translations = {
  fr: {
    badge: "ESPACE ÉTUDIANT",
    title: "Rejoindre une classe",
    subtitle: "Entrez le code communiqué par votre professeur.",
    label: "Code de la classe",
    placeholder: "Ex : 2A852B92",
    button: "Rejoindre la classe",
    loading: "Vérification...",
    back: "Retour au tableau de bord",
    success: "Classe trouvée ! Redirection...",
    errors: {
      empty: "Veuillez entrer le code de la classe.",
      invalid: "Code invalide. Vérifiez le code avec votre professeur.",
      already: "Vous êtes déjà membre de cette classe.",
      login: "Veuillez vous connecter avec un compte étudiant.",
      generic: "Une erreur est survenue. Réessayez.",
    },
    footer: "Votre classe, vos idées, votre voix.",
  },

  en: {
    badge: "STUDENT SPACE",
    title: "Join a class",
    subtitle: "Enter the code provided by your teacher.",
    label: "Class code",
    placeholder: "Ex: 2A852B92",
    button: "Join class",
    loading: "Checking...",
    back: "Back to dashboard",
    success: "Class found! Redirecting...",
    errors: {
      empty: "Please enter the class code.",
      invalid: "Invalid code. Check with your teacher.",
      already: "You are already a member of this class.",
      login: "Please log in with a student account.",
      generic: "An error occurred. Please try again.",
    },
    footer: "Your class, your ideas, your voice.",
  },

  ar: {
    badge: "فضاء التلميذ",
    title: "الانضمام إلى قسم",
    subtitle: "أدخل الرمز الذي أعطاك الأستاذ.",
    label: "رمز القسم",
    placeholder: "مثال: 2A852B92",
    button: "الانضمام إلى القسم",
    loading: "جارٍ التحقق...",
    back: "العودة إلى لوحة التحكم",
    success: "تم العثور على القسم! جارٍ تحويلك...",
    errors: {
      empty: "المرجو إدخال رمز القسم.",
      invalid: "الرمز غير صحيح. تحقق منه مع الأستاذ.",
      already: "أنت عضو بالفعل في هذا القسم.",
      login: "يرجى الدخول بحساب تلميذ.",
      generic: "وقع خطأ. حاول مرة أخرى.",
    },
    footer: "قسمك، أفكارك، صوتك.",
  },
};

export default function JoinClassPage() {
  const router = useRouter();

  const { language, setLanguage } = useLanguage();
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  const t = translations[language];
  const isArabic = language === "ar";

  async function handleJoin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (loading) return;

    setMessage("");
    setSuccess(false);

    const cleanCode = code.trim().toUpperCase();

    if (!cleanCode) {
      setMessage(t.errors.empty);
      return;
    }

    setLoading(true);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data, error } = await supabase.rpc(
        "join_class_by_code",
        {
          input_code: cleanCode,
        }
      );

      if (error) {
        console.error("PULSE JOIN CLASS ERROR:", error);

        const errorText = error.message.toLowerCase();
        const alreadyMember =
          errorText.includes("already a member") ||
          errorText.includes("already member") ||
          errorText.includes("already joined this class") ||
          errorText.includes("already belong to this class") ||
          errorText.includes("already belongs to this class");

        if (errorText.includes("invalid class code")) {
          setMessage(t.errors.invalid);
        } else if (alreadyMember) {
          setMessage(t.errors.already);
        } else if (
          errorText.includes("only students") ||
          errorText.includes("must be logged in")
        ) {
          setMessage(t.errors.login);
        } else {
          setMessage(t.errors.generic);
        }

        return;
      }

      if (!data || data.length === 0 || !data[0].class_id) {
        console.error("PULSE: No class returned after joining.", data);
        setMessage(t.errors.generic);
        return;
      }

      const joinedClassId = data[0].class_id;

      setSuccess(true);
      setMessage(t.success);

      // Direct access to the joined class
      router.replace(`/classes/${joinedClassId}`);
      router.refresh();

    } catch (error) {
      console.error("PULSE UNEXPECTED ERROR:", error);
      setMessage(t.errors.generic);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      dir={isArabic ? "rtl" : "ltr"}
      className="min-h-screen bg-[#080d1c] text-white flex items-center justify-center p-5"
    >
      <div className="w-full max-w-xl">

        <div className="flex justify-end gap-2 mb-6">
          {(["fr", "en", "ar"] as Language[]).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setLanguage(lang)}
              className={`px-4 py-2 rounded-xl text-sm border transition ${
                language === lang
                  ? "bg-purple-600 border-purple-500 text-white"
                  : "bg-slate-900 border-slate-700 text-slate-300 hover:border-purple-500"
              }`}
            >
              {lang === "fr"
                ? "🇫🇷 FR"
                : lang === "en"
                  ? "🇬🇧 EN"
                  : "🇲🇦 AR"}
            </button>
          ))}
        </div>

        <div className="bg-gradient-to-br from-[#17213c] to-[#10172a] border border-purple-500/20 rounded-3xl p-7 md:p-10 shadow-2xl">

          <div className="w-14 h-14 rounded-2xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-3xl mb-7">
            🎓
          </div>

          <p className="text-purple-300 text-xs font-bold tracking-[0.2em]">
            {t.badge}
          </p>

          <h1 className="text-3xl md:text-4xl font-bold mt-3">
            {t.title}
          </h1>

          <p className="text-slate-400 mt-4 leading-7">
            {t.subtitle}
          </p>

          <form onSubmit={handleJoin} className="mt-9">

            <label htmlFor="class-code" className="block text-sm font-semibold mb-3">
              {t.label}
            </label>

            <input
              type="text"
              id="class-code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setMessage("");
                setSuccess(false);
              }}
              placeholder={t.placeholder}
              maxLength={30}
              autoComplete="off"
              disabled={loading}
              className="w-full bg-[#0b1224] border border-slate-700 rounded-2xl px-5 py-4 text-lg font-mono tracking-widest outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition disabled:opacity-60"
            />

            {message && (
              <div
                role="status"
                aria-live="polite"
                className={`mt-5 rounded-xl p-4 text-sm border break-words ${
                  success
                    ? "bg-green-500/10 border-green-500/30 text-green-300"
                    : "bg-red-500/10 border-red-500/30 text-red-300"
                }`}
              >
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-7 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-2xl py-4 font-bold transition shadow-lg shadow-purple-900/30"
            >
              {loading ? t.loading : t.button}
            </button>

          </form>

          <div className="border-t border-slate-700/70 mt-8 pt-6">
            <Link
              href="/dashboard"
              className="text-sm text-slate-400 hover:text-white transition"
            >
              ← {t.back}
            </Link>
          </div>
        </div>

        <p className="text-center text-slate-600 text-xs mt-6">
          PULSE · {t.footer}
        </p>

      </div>
    </main>
  );
}
