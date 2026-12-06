
"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";

type UserRole = "student" | "teacher" | "admin";
type ClassItem = { id: string; name: string };

type Section = {
  id: string;
  title: string;
  description: string;
  icon: string;
  href: string;
  accent: string;
};

const translations = {
  fr: {
    welcome: "Bonjour", subtitle: "Votre espace de travail pour apprendre et collaborer.",
    dashboard: "Tableau de bord", courses: "Mes cours", votes: "Votes",
    evaluations: "Évaluations", resources: "Ressources", meetings: "Réunions",
    activities: "Activités",
    activitiesDesc: "Découvrez les défis, classements, réussites et activités de votre classe.",
    history: "Historique", logout: "Déconnexion", student: "Espace étudiant",
    teacher: "Espace professeur", admin: "Administration",
    coursesDesc: "Consultez vos cours et supports pédagogiques.",
    votesDesc: "Participez aux votes et aux sondages en direct.",
    evaluationsDesc: "Évaluez les présentations et les travaux.",
    resourcesDesc: "Retrouvez vos documents et fichiers.",
    meetingsDesc: "Rejoignez vos cours à distance.",
    historyDesc: "Consultez vos anciennes activités.",
    classSpace: "Mes classes", classDesc: "Accédez à vos classes et à vos espaces scolaires.",
    joinClass: "Rejoindre une classe", joinClassDesc: "Entrez le code communiqué par votre professeur.",
    joinClassAction: "Rejoindre maintenant", noClass: "Vous n'avez encore rejoint aucune classe.",
    classesError: "Impossible de charger vos classes. Vérifiez vos accès et réessayez.",
    loading: "Chargement de votre espace...", loadError: "Impossible de charger votre profil.",
    retry: "Réessayer", account: "Compte", profile: "Mon profil",
    settings: "Paramètres", notifications: "Notifications", secure: "Espace sécurisé",
    classesCount: "classes", addClass: "Ajouter une classe", open: "Ouvrir",
    quickAccess: "Accès rapide", explore: "Retrouvez rapidement vos outils de travail.",
    navigation: "Navigation", studentLabel: "Élève", teacherLabel: "Enseignant",
    adminLabel: "Administrateur", logoutConfirm: "Déconnexion...",
    cancel: "Annuler", confirmLogout: "Se déconnecter ?",
    confirmLogoutText: "Voulez-vous vraiment vous déconnecter de votre compte ?",
    yesLogout: "Oui, déconnecter", spaces: "espaces", home: "Accueil",
    classCountLabel: "Espace(s) de classe",
  },
  en: {
    welcome: "Welcome", subtitle: "Your workspace to learn and collaborate.",
    dashboard: "Dashboard", courses: "My courses", votes: "Votes",
    evaluations: "Evaluations", resources: "Resources", meetings: "Meetings",
    activities: "Activities",
    activitiesDesc: "Explore challenges, rankings, achievements and class activities.",
    history: "History", logout: "Log out", student: "Student space",
    teacher: "Teacher space", admin: "Administration",
    coursesDesc: "Explore your courses and learning materials.",
    votesDesc: "Participate in live votes and polls.",
    evaluationsDesc: "Evaluate presentations and assignments.",
    resourcesDesc: "Find your documents and files.",
    meetingsDesc: "Join your remote classes.",
    historyDesc: "Review your previous activities.",
    classSpace: "My classes", classDesc: "Access your classes and school workspaces.",
    joinClass: "Join a class", joinClassDesc: "Enter the code provided by your teacher.",
    joinClassAction: "Join now", noClass: "You haven't joined any classes yet.",
    classesError: "Could not load your classes. Check your access and try again.",
    loading: "Loading your workspace...", loadError: "Unable to load your profile.",
    retry: "Try again", account: "Account", profile: "My profile",
    settings: "Settings", notifications: "Notifications", secure: "Secure space",
    classesCount: "classes", addClass: "Add a class", open: "Open",
    quickAccess: "Quick access", explore: "Quickly find your workspace tools.",
    navigation: "Navigation", studentLabel: "Student", teacherLabel: "Teacher",
    adminLabel: "Administrator", logoutConfirm: "Logging out...",
    cancel: "Cancel", confirmLogout: "Log out?",
    confirmLogoutText: "Are you sure you want to log out of your account?",
    yesLogout: "Yes, log out", spaces: "spaces", home: "Home",
    classCountLabel: "Class workspace(s)",
  },
  ar: {
    welcome: "مرحباً", subtitle: "فضاؤك للتعلم والتعاون.",
    dashboard: "لوحة التحكم", courses: "دروسي", votes: "التصويتات",
    evaluations: "التقييمات", resources: "الموارد", meetings: "الاجتماعات",
    activities: "الأنشطة",
    activitiesDesc: "اكتشف التحديات والترتيب والإنجازات وأنشطة القسم.",
    history: "السجل", logout: "تسجيل الخروج", student: "فضاء التلميذ",
    teacher: "فضاء الأستاذ", admin: "الإدارة",
    coursesDesc: "اطلع على دروسك ومواردك التعليمية.",
    votesDesc: "شارك في التصويتات والاستطلاعات المباشرة.",
    evaluationsDesc: "قيّم العروض والأعمال.",
    resourcesDesc: "اعثر على وثائقك وملفاتك.",
    meetingsDesc: "انضم إلى حصصك عن بعد.",
    historyDesc: "اطلع على أنشطتك السابقة.",
    classSpace: "أقسامي", classDesc: "ادخل إلى أقسامك وفضاءاتك الدراسية.",
    joinClass: "الانضمام إلى قسم", joinClassDesc: "أدخل الرمز الذي أعطاك الأستاذ.",
    joinClassAction: "انضم الآن", noClass: "لم تنضم إلى أي قسم بعد.",
    classesError: "تعذّر تحميل أقسامك. تحقّق من صلاحية الوصول ثم أعد المحاولة.",
    loading: "جار تحميل فضائك...", loadError: "تعذر تحميل معلومات حسابك.",
    retry: "إعادة المحاولة", account: "الحساب", profile: "ملفي الشخصي",
    settings: "الإعدادات", notifications: "الإشعارات", secure: "فضاء آمن",
    classesCount: "أقسام", addClass: "إضافة قسم", open: "فتح",
    quickAccess: "الوصول السريع", explore: "اعثر بسرعة على أدوات العمل الخاصة بك.",
    navigation: "التنقل", studentLabel: "تلميذ", teacherLabel: "أستاذ",
    adminLabel: "مسؤول", logoutConfirm: "جار تسجيل الخروج...",
    cancel: "إلغاء", confirmLogout: "تسجيل الخروج؟",
    confirmLogoutText: "هل تريد حقاً تسجيل الخروج من حسابك؟",
    yesLogout: "نعم، تسجيل الخروج", spaces: "فضاءات", home: "الرئيسية",
    classCountLabel: "فضاءات الأقسام",
  },
};

const iconStyles: Record<string, string> = {
  courses: "border-sky-400/20 bg-sky-400/10 text-sky-300 group-hover:bg-sky-400/15",
  votes: "border-emerald-400/20 bg-emerald-400/10 text-emerald-300 group-hover:bg-emerald-400/15",
  evaluations: "border-amber-400/20 bg-amber-400/10 text-amber-300 group-hover:bg-amber-400/15",
  resources: "border-orange-400/20 bg-orange-400/10 text-orange-300 group-hover:bg-orange-400/15",
  meetings: "border-violet-400/20 bg-violet-400/10 text-violet-300 group-hover:bg-violet-400/15",
  activities: "border-fuchsia-400/20 bg-fuchsia-400/10 text-fuchsia-300 group-hover:bg-fuchsia-400/15",
  history: "border-rose-400/20 bg-rose-400/10 text-rose-300 group-hover:bg-rose-400/15",
};

export default function DashboardPage() {
  const router = useRouter();
  const { language: lang, setLanguage: setLang } = useLanguage();
  const t = translations[lang];
  const isArabic = lang === "ar";

  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [error, setError] = useState(false);
  const [role, setRole] = useState<UserRole | null>(null);
  const [name, setName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [classesError, setClassesError] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(false);
    setClassesError(false);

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
        .select("first_name, last_name, role, avatar_url")
        .eq("id", user.id)
        .single();

      if (profileError || !profile) {
        console.error("Dashboard profile error:", profileError);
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

      const fullName = [profile.first_name, profile.last_name]
        .filter(Boolean)
        .join(" ")
        .trim();

      setName(fullName || user.email?.split("@")[0] || "PULSE");
      setRole(userRole);
      setAvatarUrl(null);

      if (profile.avatar_url) {
        const { data: avatarData, error: avatarError } =
          await supabase.storage
            .from("avatars")
            .createSignedUrl(profile.avatar_url, 3600);

        if (avatarError) {
          console.error("Dashboard avatar error:", avatarError);
        } else if (avatarData?.signedUrl) {
          setAvatarUrl(avatarData.signedUrl);
        }
      }

      if (userRole === "student") {
        const { data: memberships, error: membershipError } = await supabase
          .from("class_members")
          .select("class_id")
          .eq("student_id", user.id);

        if (membershipError) {
          setClassesError(true);
          setClasses([]);
        } else if (memberships?.length) {
          const classIds = memberships.map((item) => item.class_id);

          const { data: classrooms, error: classError } = await supabase
            .from("classes")
            .select("id, name")
            .in("id", classIds)
            .order("name", { ascending: true });

          if (classError) {
            setClassesError(true);
            setClasses([]);
          } else {
            setClasses(classrooms ?? []);
          }
        } else {
          setClasses([]);
        }
      } else {
        setClasses([]);
      }

      setLoading(false);
    } catch (err) {
      console.error("Dashboard error:", err);
      setError(true);
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const task = window.setTimeout(() => void loadDashboard(), 0);
    return () => window.clearTimeout(task);
  }, [loadDashboard]);

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      const { error: logoutError } = await supabase.auth.signOut();

      if (logoutError) {
        console.error("Logout error:", logoutError);
        setLoggingOut(false);
        return;
      }

      router.replace("/login");
    } catch (err) {
      console.error("Logout error:", err);
      setLoggingOut(false);
    }
  }

  const roleName =
    role === "student" ? t.student : role === "teacher" ? t.teacher : t.admin;

  const roleLabel =
    role === "student"
      ? t.studentLabel
      : role === "teacher"
        ? t.teacherLabel
        : t.adminLabel;

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  const sections: Section[] = [
    {
      id: "courses",
      title: t.courses,
      description: t.coursesDesc,
      icon: "📚",
      href: "/courses",
      accent: "sky",
    },
    {
      id: "votes",
      title: t.votes,
      description: t.votesDesc,
      icon: "🗳️",
      href: "/votes",
      accent: "emerald",
    },
    {
      id: "evaluations",
      title: t.evaluations,
      description: t.evaluationsDesc,
      icon: "⭐",
      href: "/evaluations",
      accent: "amber",
    },
    {
      id: "resources",
      title: t.resources,
      description: t.resourcesDesc,
      icon: "📁",
      href: "/resources",
      accent: "orange",
    },
    {
      id: "meetings",
      title: t.meetings,
      description: t.meetingsDesc,
      icon: "🎥",
      href: "/meetings",
      accent: "violet",
    },
    {
      id: "activities",
      title: t.activities,
      description: t.activitiesDesc,
      icon: "🏆",
      href: "/activities",
      accent: "fuchsia",
    },
    {
      id: "history",
      title: t.history,
      description: t.historyDesc,
      icon: "🕘",
      href: "/history",
      accent: "rose",
    },
  ];

  const menu = [
    {
      id: "dashboard",
      label: t.dashboard,
      icon: "⌂",
      href: "/dashboard",
    },
    ...sections.map((item) => ({
      id: item.id,
      label: item.title,
      icon: item.icon,
      href: item.href,
    })),
    ...(role === "teacher" || role === "admin"
      ? [
          {
            id: "classes",
            label: t.classSpace,
            icon: "🏫",
            href: "/classes",
          },
        ]
      : role === "student"
        ? [
            {
              id: "join-class",
              label: t.joinClass,
              icon: "＋",
              href: "/join-class",
            },
          ]
        : []),
    {
      id: "profile",
      label: t.profile,
      icon: "👤",
      href: "/profile",
    },
    {
      id: "settings",
      label: t.settings,
      icon: "⚙️",
      href: "/settings",
    },
  ];

  if (loading) {
    return (
      <main
        dir={isArabic ? "rtl" : "ltr"}
        className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#090D18] px-5 text-white"
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-500/10 text-3xl shadow-xl shadow-violet-950/20">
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
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-red-400/20 bg-red-400/10 text-3xl">
          ⚠️
        </div>

        <div className="text-center">
          <h2 className="text-xl font-bold">{t.loadError}</h2>
          <p className="mt-2 text-sm text-slate-400">{t.classesError}</p>
        </div>

        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="min-h-11 rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold transition hover:bg-violet-500"
        >
          {t.retry}
        </button>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="text-sm text-slate-400 transition hover:text-white"
        >
          {t.logout}
        </button>
      </main>
    );
  }

  return (
    <main
      dir={isArabic ? "rtl" : "ltr"}
      className="min-h-screen bg-[#090D18] text-slate-100"
    >
      <div className="flex min-h-screen flex-col lg:flex-row">
        <aside className="z-20 flex w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#0D1424] lg:sticky lg:top-0 lg:h-screen lg:min-h-0 lg:w-[258px] lg:overflow-hidden lg:border-b-0 lg:border-e lg:border-white/[0.08]">
          {/* Logo */}
          <div className="flex shrink-0 items-center justify-between px-5 py-5 lg:px-6 lg:py-7">
            <Link
              href="/dashboard"
              className="flex items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
              aria-label="PULSE Dashboard"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-2xl shadow-lg shadow-violet-950/30">
                ⚡
              </div>

              <div>
                <h1 className="text-2xl font-black tracking-[0.07em]">
                  PULSE<span className="text-violet-400">.</span>
                </h1>
                <p className="text-[9px] font-semibold tracking-[0.2em] text-slate-500">
                  LEARN. SHARE. VOTE.
                </p>
              </div>
            </Link>

            <span className="flex items-center gap-2 rounded-full border border-emerald-400/15 bg-emerald-400/[0.06] px-3 py-1.5 text-[10px] font-medium text-emerald-300 lg:hidden">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              PULSE
            </span>
          </div>

          {/* Account type */}
          <div className="mx-4 mb-5 shrink-0 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3.5 lg:mx-5">
            <p className="mb-2 text-[10px] font-bold tracking-[0.16em] text-slate-500">
              {t.account.toUpperCase()}
            </p>

            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-sm">
                {role === "student"
                  ? "🎓"
                  : role === "teacher"
                    ? "👨‍🏫"
                    : "⚙️"}
              </span>
              <span className="text-sm font-semibold text-slate-200">
                {roleName}
              </span>
            </div>
          </div>

          {/* Navigation: only this area scrolls on desktop */}
          <div className="flex min-h-0 flex-col px-3 lg:flex-1 lg:overflow-hidden lg:px-4">
            <p className="mb-2 shrink-0 px-2 text-[10px] font-bold uppercase tracking-[0.17em] text-slate-600">
              {t.navigation}
            </p>

            <nav
              aria-label={t.navigation}
              className="flex flex-col gap-1.5 overflow-x-hidden pb-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain"
            >
              {menu.map((item) => {
                const active = item.id === "dashboard";

                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`group flex min-h-10 shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm font-medium transition-all ${
                      active
                        ? "border border-violet-400/20 bg-violet-500/15 text-violet-100"
                        : "border border-transparent text-slate-400 hover:bg-white/[0.045] hover:text-white"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg ${
                        active
                          ? "bg-violet-500/20"
                          : "bg-white/[0.035] group-hover:bg-white/[0.07]"
                      }`}
                    >
                      {item.icon}
                    </span>

                    <span className="min-w-0 flex-1 whitespace-nowrap">
                      {item.label}
                    </span>

                    {active && (
                      <span className="ms-auto h-1.5 w-1.5 shrink-0 rounded-full bg-violet-300" />
                    )}
                  </Link>
                );
              })}

              {role === "admin" && (
                <Link
                  href="/admin"
                  className="group flex min-h-10 shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm font-medium text-slate-400 transition hover:bg-white/[0.045] hover:text-white"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.035] text-lg">
                    ⚙️
                  </span>
                  <span>{t.admin}</span>
                </Link>
              )}
            </nav>
          </div>

          {/* Fixed account area at the bottom */}
          <div className="mt-4 shrink-0 border-t border-white/[0.08] bg-[#0D1424] p-4 lg:mt-0 lg:p-5">
            <div className="mb-2 flex min-w-0 items-center gap-3 rounded-xl p-1.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-violet-400/25 bg-violet-500/15 text-sm font-bold text-violet-200">
                {avatarUrl ? (
                  <Image
                    src={avatarUrl}
                    alt="Profile"
                    width={40}
                    height={40}
                    unoptimized
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials || "P"
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">
                  {name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {t.account} · {roleLabel}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowLogoutConfirm(true)}
              disabled={loggingOut}
              className="flex min-h-10 w-full shrink-0 items-center gap-3 rounded-lg px-3 text-start text-sm text-rose-300/80 transition hover:bg-rose-400/[0.07] hover:text-rose-200 disabled:opacity-50"
            >
              <span>↪</span>
              {loggingOut ? t.logoutConfirm : t.logout}
            </button>
          </div>
        </aside>

        <section className="min-w-0 flex-1">
          <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-9 lg:py-8">
            <header className="mb-8 flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-6 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <p className="mb-2 text-xs font-semibold tracking-wide text-violet-300">
                  {t.dashboard}
                </p>

                <h2 className="break-words text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  {t.welcome},{" "}
                  <span className="text-violet-300">{name}</span>
                </h2>

                <p className="mt-1.5 text-sm text-slate-500">{roleName}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <span className="hidden items-center gap-2 rounded-xl border border-emerald-400/10 bg-emerald-400/[0.045] px-3.5 py-2.5 text-xs text-emerald-300 sm:flex">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  {t.secure}
                </span>

                <Link
                  href="/notifications"
                  aria-label={t.notifications}
                  className="flex min-h-10 items-center gap-2 rounded-xl border border-white/[0.09] bg-[#111A2B] px-3.5 text-sm text-slate-300 transition hover:border-violet-400/30 hover:text-white"
                >
                  <span>🔔</span>
                  <span>{t.notifications}</span>
                </Link>

                <select
                  value={lang}
                  onChange={(event) =>
                    setLang(event.target.value as Language)
                  }
                  aria-label="Language"
                  className="min-h-10 cursor-pointer rounded-xl border border-white/[0.09] bg-[#111A2B] px-3 text-sm text-slate-200 outline-none transition hover:border-violet-400/30 focus:border-violet-400"
                >
                  <option value="fr">🇫🇷 Français</option>
                  <option value="en">🇬🇧 English</option>
                  <option value="ar">🇲🇦 العربية</option>
                </select>
              </div>
            </header>

            <section className="mb-9 overflow-hidden rounded-2xl border border-violet-400/15 bg-gradient-to-r from-[#17152D] via-[#151B31] to-[#111A2B] p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-300/15 bg-violet-400/10 text-xl">
                    ✨
                  </div>

                  <div>
                    <h3 className="text-base font-semibold text-white">
                      {t.subtitle}
                    </h3>
                    <p className="mt-1 text-sm text-slate-400">
                      {t.explore}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2 rounded-xl border border-white/[0.08] bg-black/10 px-4 py-3">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="text-xs font-medium text-slate-300">
                    {t.secure}
                  </span>
                </div>
              </div>
            </section>

            {role === "student" && (
              <section className="mb-10">
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="mb-1.5 text-[10px] font-bold tracking-[0.16em] text-violet-300">
                      PULSE
                    </p>
                    <h3 className="text-xl font-bold sm:text-2xl">
                      {t.classSpace}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {classes.length} {t.classesCount}
                    </p>
                  </div>

                  <Link
                    href="/join-class"
                    className="flex min-h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-950/20 transition hover:-translate-y-0.5 hover:bg-violet-500"
                  >
                    <span>＋</span>
                    {t.addClass}
                  </Link>
                </div>

                {classesError ? (
                  <div
                    role="alert"
                    className="rounded-2xl border border-red-400/20 bg-red-400/[0.05] p-5 text-sm text-red-200"
                  >
                    <p>{t.classesError}</p>
                    <button
                      type="button"
                      onClick={() => void loadDashboard()}
                      className="mt-3 min-h-9 rounded-lg border border-red-300/20 px-4 hover:bg-red-400/10"
                    >
                      {t.retry}
                    </button>
                  </div>
                ) : classes.length ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {classes.map((classroom, index) => (
                      <article
                        key={classroom.id}
                        className="group rounded-2xl border border-white/[0.08] bg-[#111A2B] p-4 transition duration-200 hover:-translate-y-1 hover:border-violet-400/30 hover:bg-[#151F34]"
                      >
                        <div className="mb-4 flex items-center justify-between">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-400/15 bg-violet-500/10 text-xl">
                            🎓
                          </div>
                          <span className="text-xs text-slate-600">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                        </div>

                        <h4 className="break-words font-semibold text-white">
                          {classroom.name}
                        </h4>

                        <Link
                          href={`/classes/${classroom.id}`}
                          className="mt-4 flex min-h-10 items-center justify-center gap-2 rounded-lg border border-violet-400/20 bg-violet-500/[0.07] px-3 text-sm font-semibold text-violet-200 transition hover:bg-violet-600 hover:text-white"
                        >
                          {t.open}
                          <span>→</span>
                        </Link>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-white/10 bg-[#101827] px-6 py-9 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/10 text-3xl">
                      🏫
                    </div>

                    <h4 className="mt-4 font-semibold text-white">
                      {t.noClass}
                    </h4>

                    <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
                      {t.joinClassDesc}
                    </p>

                    <Link
                      href="/join-class"
                      className="mt-5 inline-flex min-h-10 items-center rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white transition hover:bg-violet-500"
                    >
                      {t.joinClassAction}
                    </Link>
                  </div>
                )}
              </section>
            )}

            {(role === "teacher" || role === "admin") && (
              <section className="mb-10">
                <div className="mb-4">
                  <p className="mb-1.5 text-[10px] font-bold tracking-[0.16em] text-violet-300">
                    PULSE
                  </p>
                  <h3 className="text-xl font-bold sm:text-2xl">
                    {t.classSpace}
                  </h3>
                </div>

                <Link
                  href="/classes"
                  className="group flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-[#111A2B] p-5 transition hover:border-violet-400/30 hover:bg-[#151F34]"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-violet-400/15 bg-violet-500/10 text-2xl">
                    🏫
                  </div>

                  <div className="min-w-0 flex-1">
                    <h4 className="font-semibold text-white">
                      {t.classSpace}
                    </h4>
                    <p className="mt-1 text-sm text-slate-400">
                      {t.classDesc}
                    </p>
                  </div>

                  <span className="text-xl text-slate-500 transition group-hover:text-violet-300">
                    →
                  </span>
                </Link>
              </section>
            )}

            <section>
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="mb-1.5 text-[10px] font-bold tracking-[0.16em] text-violet-300">
                    PULSE
                  </p>
                  <h3 className="text-xl font-bold sm:text-2xl">
                    {t.quickAccess}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {t.explore}
                  </p>
                </div>

                <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-slate-400">
                  {sections.length} {t.spaces}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {sections.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="group flex min-h-[205px] flex-col rounded-2xl border border-white/[0.08] bg-[#111A2B] p-5 text-start transition-all duration-200 hover:-translate-y-1 hover:border-white/[0.15] hover:bg-[#151F34] hover:shadow-xl hover:shadow-black/10"
                  >
                    <div className="mb-5 flex w-full items-center justify-between">
                      <div
                        className={`flex h-12 w-12 items-center justify-center rounded-xl border text-2xl transition group-hover:scale-105 ${iconStyles[item.id]}`}
                      >
                        {item.icon}
                      </div>

                      <span className="flex h-8 w-8 items-center justify-center rounded-full text-lg text-slate-600 transition group-hover:bg-white/[0.05] group-hover:text-white">
                        →
                      </span>
                    </div>

                    <h4 className="text-lg font-bold text-white transition group-hover:text-violet-200">
                      {item.title}
                    </h4>

                    <p className="mt-2 flex-1 text-sm leading-6 text-slate-400">
                      {item.description}
                    </p>

                    <div className="mt-5 flex items-center justify-between border-t border-white/[0.07] pt-3.5">
                      <span className="text-xs font-medium text-slate-500">
                        {t.open}
                      </span>
                      <span className="text-xs font-semibold text-violet-300 transition group-hover:text-violet-200">
                        {item.title} →
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>

            <footer className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/[0.07] py-6 text-center sm:flex-row sm:text-start">
              <p className="text-[11px] tracking-wide text-slate-600">
                PULSE · LEARN. SHARE. VOTE.
              </p>
              <p className="text-[11px] text-slate-600">{t.secure}</p>
            </footer>
          </div>
        </section>
      </div>

      {showLogoutConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !loggingOut) {
              setShowLogoutConfirm(false);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-title"
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#111A2B] p-6 shadow-2xl shadow-black/40"
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-rose-400/15 bg-rose-400/10 text-xl">
              ↪
            </div>

            <h3 id="logout-title" className="text-lg font-bold text-white">
              {t.confirmLogout}
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-400">
              {t.confirmLogoutText}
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
                {loggingOut ? t.logoutConfirm : t.yesLogout}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
