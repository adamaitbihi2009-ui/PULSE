
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";

type UserRole = "student" | "teacher" | "admin";

const translations = {
  fr: {
    title: "Paramètres",
    subtitle: "Gérez les préférences de votre compte PULSE.",
    account: "Informations du compte",
    accountDesc: "Les informations associées à votre compte.",
    name: "Nom complet",
    email: "Adresse e-mail",
    role: "Type de compte",
    student: "Élève",
    teacher: "Enseignant",
    admin: "Administrateur",
    language: "Langue",
    languageDesc: "Choisissez la langue de votre interface.",
    french: "Français",
    english: "English",
    arabic: "العربية",
    appearance: "Apparence",
    appearanceDesc: "L'interface PULSE utilise actuellement le thème sombre.",
    dark: "Thème sombre",
    active: "Actif",
    notifications: "Notifications",
    notificationsDesc: "Consultez et gérez vos notifications.",
    openNotifications: "Ouvrir les notifications",
    security: "Sécurité et session",
    securityDesc: "Gérez votre session actuelle.",
    logout: "Se déconnecter",
    logoutDesc: "Fermer votre session PULSE sur cet appareil.",
    loading: "Chargement des paramètres...",
    error: "Impossible de charger les informations du compte.",
    retry: "Réessayer",
    back: "Retour au tableau de bord",
    confirmTitle: "Déconnexion ?",
    confirmText: "Voulez-vous vraiment vous déconnecter de votre compte ?",
    cancel: "Annuler",
    confirm: "Oui, me déconnecter",
    loggingOut: "Déconnexion...",
    saved: "La langue est enregistrée automatiquement.",
    home: "Accueil",
  },
  en: {
    title: "Settings",
    subtitle: "Manage your PULSE account preferences.",
    account: "Account information",
    accountDesc: "Information associated with your account.",
    name: "Full name",
    email: "Email address",
    role: "Account type",
    student: "Student",
    teacher: "Teacher",
    admin: "Administrator",
    language: "Language",
    languageDesc: "Choose your interface language.",
    french: "Français",
    english: "English",
    arabic: "العربية",
    appearance: "Appearance",
    appearanceDesc: "The PULSE interface currently uses dark mode.",
    dark: "Dark theme",
    active: "Active",
    notifications: "Notifications",
    notificationsDesc: "View and manage your notifications.",
    openNotifications: "Open notifications",
    security: "Security and session",
    securityDesc: "Manage your current session.",
    logout: "Log out",
    logoutDesc: "Close your PULSE session on this device.",
    loading: "Loading settings...",
    error: "Unable to load account information.",
    retry: "Try again",
    back: "Back to dashboard",
    confirmTitle: "Log out?",
    confirmText: "Are you sure you want to log out of your account?",
    cancel: "Cancel",
    confirm: "Yes, log out",
    loggingOut: "Logging out...",
    saved: "Your language is saved automatically.",
    home: "Home",
  },
  ar: {
    title: "الإعدادات",
    subtitle: "قم بإدارة تفضيلات حسابك في PULSE.",
    account: "معلومات الحساب",
    accountDesc: "المعلومات المرتبطة بحسابك.",
    name: "الاسم الكامل",
    email: "البريد الإلكتروني",
    role: "نوع الحساب",
    student: "تلميذ",
    teacher: "أستاذ",
    admin: "مسؤول",
    language: "اللغة",
    languageDesc: "اختر لغة واجهة التطبيق.",
    french: "Français",
    english: "English",
    arabic: "العربية",
    appearance: "المظهر",
    appearanceDesc: "تستخدم واجهة PULSE حالياً الوضع الداكن.",
    dark: "الوضع الداكن",
    active: "مفعّل",
    notifications: "الإشعارات",
    notificationsDesc: "اطلع على إشعاراتك وقم بإدارتها.",
    openNotifications: "فتح الإشعارات",
    security: "الأمان والجلسة",
    securityDesc: "إدارة جلستك الحالية.",
    logout: "تسجيل الخروج",
    logoutDesc: "إنهاء جلسة PULSE على هذا الجهاز.",
    loading: "جار تحميل الإعدادات...",
    error: "تعذر تحميل معلومات الحساب.",
    retry: "إعادة المحاولة",
    back: "العودة إلى لوحة التحكم",
    confirmTitle: "تسجيل الخروج؟",
    confirmText: "هل تريد حقاً تسجيل الخروج من حسابك؟",
    cancel: "إلغاء",
    confirm: "نعم، تسجيل الخروج",
    loggingOut: "جار تسجيل الخروج...",
    saved: "يتم حفظ اللغة تلقائياً.",
    home: "الرئيسية",
  },
};

export default function SettingsPage() {
  const router = useRouter();
  const { language, setLanguage } = useLanguage();

  const t = translations[language];
  const isArabic = language === "ar";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(false);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("first_name, last_name, role")
        .eq("id", user.id)
        .single();

      if (profileError || !profile) {
        console.error("Settings profile error:", profileError);
        setError(true);
        setLoading(false);
        return;
      }

      const userRole = profile.role as UserRole;

      if (!["student", "teacher", "admin"].includes(userRole)) {
        setError(true);
        setLoading(false);
        return;
      }

      const name = [profile.first_name, profile.last_name]
        .filter(Boolean)
        .join(" ")
        .trim();

      setFullName(name || user.email?.split("@")[0] || "PULSE");
      setEmail(user.email || "");
      setRole(userRole);
      setLoading(false);
    } catch (err) {
      console.error("Settings loading error:", err);
      setError(true);
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const task = window.setTimeout(() => {
      void loadSettings();
    }, 0);

    return () => window.clearTimeout(task);
  }, [loadSettings]);

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      const { error: logoutError } = await supabase.auth.signOut();

      if (logoutError) {
        console.error("Settings logout error:", logoutError);
        setLoggingOut(false);
        return;
      }

      router.replace("/login");
    } catch (err) {
      console.error("Settings logout error:", err);
      setLoggingOut(false);
    }
  }

  const roleLabel =
    role === "student"
      ? t.student
      : role === "teacher"
        ? t.teacher
        : t.admin;

  if (loading) {
    return (
      <main
        dir={isArabic ? "rtl" : "ltr"}
        className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#090D18] px-5 text-white"
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-500/10 text-3xl">
          ⚡
        </div>

        <div className="text-center">
          <h1 className="text-2xl font-black tracking-[0.18em]">
            PULSE<span className="text-violet-400">.</span>
          </h1>
          <p className="mt-2 text-sm text-slate-400">{t.loading}</p>
        </div>

        <div className="h-1 w-40 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-violet-400" />
        </div>
      </main>
    );
  }

  if (error || !role) {
    return (
      <main
        dir={isArabic ? "rtl" : "ltr"}
        className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#090D18] px-6 text-white"
      >
        <div className="text-4xl">⚠️</div>

        <h2 className="text-xl font-bold">{t.error}</h2>

        <button
          type="button"
          onClick={() => void loadSettings()}
          className="min-h-11 rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold transition hover:bg-violet-500"
        >
          {t.retry}
        </button>

        <Link
          href="/dashboard"
          className="text-sm text-slate-400 transition hover:text-white"
        >
          {t.back}
        </Link>
      </main>
    );
  }

  return (
    <main
      dir={isArabic ? "rtl" : "ltr"}
      className="min-h-screen bg-[#090D18] text-slate-100"
    >
      <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6 lg:px-8 lg:py-10">
        <header className="mb-8 flex flex-col gap-4 border-b border-white/[0.07] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              href="/dashboard"
              className="mb-4 inline-flex items-center gap-2 text-xs font-medium text-slate-500 transition hover:text-violet-300"
            >
              <span>←</span>
              {t.back}
            </Link>

            <p className="mb-2 text-xs font-semibold tracking-wide text-violet-300">
              PULSE · {t.home}
            </p>

            <h1 className="text-3xl font-bold tracking-tight text-white">
              {t.title}
            </h1>

            <p className="mt-2 text-sm text-slate-400">
              {t.subtitle}
            </p>
          </div>

          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-500/10 text-2xl">
            ⚙️
          </div>
        </header>

        <div className="space-y-5">
          <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111A2B]">
            <div className="border-b border-white/[0.07] px-5 py-5 sm:px-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-xl">
                  👤
                </span>

                <div>
                  <h2 className="font-bold text-white">{t.account}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {t.accountDesc}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
              <div>
                <p className="mb-2 text-xs font-medium text-slate-500">
                  {t.name}
                </p>
                <p className="break-words text-sm font-semibold text-slate-200">
                  {fullName}
                </p>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-slate-500">
                  {t.email}
                </p>
                <p className="break-all text-sm font-semibold text-slate-200">
                  {email || "—"}
                </p>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-slate-500">
                  {t.role}
                </p>
                <span className="inline-flex items-center gap-2 rounded-lg border border-violet-400/15 bg-violet-500/10 px-3 py-2 text-sm font-semibold text-violet-200">
                  {role === "student"
                    ? "🎓"
                    : role === "teacher"
                      ? "👨‍🏫"
                      : "⚙️"}
                  {roleLabel}
                </span>
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111A2B]">
            <div className="border-b border-white/[0.07] px-5 py-5 sm:px-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/10 text-xl">
                  🌐
                </span>

                <div>
                  <h2 className="font-bold text-white">{t.language}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {t.languageDesc}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6">
              <div className="grid gap-3 sm:grid-cols-3">
                {(
                  [
                    { value: "fr", label: t.french, flag: "🇫🇷" },
                    { value: "en", label: t.english, flag: "🇬🇧" },
                    { value: "ar", label: t.arabic, flag: "🇲🇦" },
                  ] as const
                ).map((item) => {
                  const selected = language === item.value;

                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setLanguage(item.value as Language)}
                      aria-pressed={selected}
                      className={`flex min-h-14 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                        selected
                          ? "border-violet-400/40 bg-violet-500/10 text-violet-100"
                          : "border-white/[0.08] bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-white"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <span className="text-xl">{item.flag}</span>
                        {item.label}
                      </span>

                      {selected && (
                        <span className="text-violet-300">✓</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <p className="mt-4 text-xs text-slate-500">
                ✓ {t.saved}
              </p>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111A2B]">
            <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-xl">
                  🌙
                </span>

                <div>
                  <h2 className="font-bold text-white">{t.appearance}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {t.appearanceDesc}
                  </p>
                </div>
              </div>

              <span className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-400/15 bg-emerald-400/[0.06] px-3 py-2 text-xs font-semibold text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                {t.dark} · {t.active}
              </span>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111A2B]">
            <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-xl">
                  🔔
                </span>

                <div>
                  <h2 className="font-bold text-white">{t.notifications}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {t.notificationsDesc}
                  </p>
                </div>
              </div>

              <Link
                href="/notifications"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-violet-400/20 bg-violet-500/[0.08] px-4 py-2 text-sm font-semibold text-violet-200 transition hover:bg-violet-500/15"
              >
                {t.openNotifications}
                <span>→</span>
              </Link>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-rose-400/10 bg-[#111A2B]">
            <div className="border-b border-white/[0.07] px-5 py-5 sm:px-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-xl">
                  🔐
                </span>

                <div>
                  <h2 className="font-bold text-white">{t.security}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {t.securityDesc}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div>
                <p className="font-semibold text-slate-200">{t.logout}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {t.logoutDesc}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowLogoutConfirm(true)}
                disabled={loggingOut}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-400/20 bg-rose-500/[0.08] px-5 py-2.5 text-sm font-semibold text-rose-300 transition hover:bg-rose-500/15 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>↪</span>
                {t.logout}
              </button>
            </div>
          </section>
        </div>

        <footer className="mt-8 border-t border-white/[0.07] py-6 text-center">
          <p className="text-[11px] tracking-wide text-slate-600">
            PULSE · LEARN. SHARE. VOTE.
          </p>
        </footer>
      </div>

      {showLogoutConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !loggingOut
            ) {
              setShowLogoutConfirm(false);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-logout-title"
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#111A2B] p-6 shadow-2xl shadow-black/40"
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-rose-400/15 bg-rose-400/10 text-xl">
              ↪
            </div>

            <h3
              id="settings-logout-title"
              className="text-lg font-bold text-white"
            >
              {t.confirmTitle}
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-400">
              {t.confirmText}
            </p>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => setShowLogoutConfirm(false)}
                className="min-h-10 rounded-xl border border-white/10 px-4 text-sm font-medium text-slate-300 transition hover:bg-white/[0.05] disabled:opacity-50"
              >
                {t.cancel}
              </button>

              <button
                type="button"
                disabled={loggingOut}
                onClick={() => void handleLogout()}
                className="min-h-10 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:cursor-wait disabled:opacity-50"
              >
                {loggingOut ? t.loggingOut : t.confirm}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
