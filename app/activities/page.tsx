
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";

type UserRole = "student" | "teacher" | "admin";

type ClassItem = {
  id: string;
  name: string;
};

type LeaderboardRow = {
  rank_number: number;
  student_id: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  total_xp: number;
};

type XPTransaction = {
  id: string;
  event_type: string;
  points: number;
  created_at: string;
};

type ActivityEvent = {
  id: string;
  class_id: string;
  event_type: string;
  title: string;
  created_at: string;
};

const translations = {
  fr: {
    title: "Activités",
    subtitle: "Suivez votre progression et découvrez les élèves les plus actifs.",
    dashboard: "Tableau de bord",
    profile: "Mon profil",
    notifications: "Notifications",
    loading: "Chargement des activités...",
    loadError: "Impossible de charger vos informations.",
    retry: "Réessayer",
    chooseClass: "Choisir une classe",
    noClasses: "Aucune classe disponible pour le moment.",
    noClassesDesc: "Rejoignez une classe pour découvrir les activités et le classement.",
    joinClass: "Rejoindre une classe",
    myXP: "Mes points XP",
    earnedPoints: "Points gagnés dans cette classe",
    leaderboard: "Classement",
    topThree: "Les 3 élèves les plus actifs",
    first: "1er",
    second: "2e",
    third: "3e",
    points: "XP",
    noLeaderboard: "Aucun élève dans le classement pour le moment.",
    yourPosition: "Votre position",
    inTopThree: "Vous êtes dans le Top 3 !",
    outsideTopThree: "Continuez à participer pour rejoindre le Top 3.",
    notStudent: "Espace enseignant",
    teacherDesc: "Consultez le classement et les activités de vos classes.",
    adminTitle: "Espace administrateur",
    adminDesc: "Le classement des classes est actuellement disponible pour les élèves et les enseignants.",
    recentActivities: "Activités récentes",
    recentDesc: "Découvrez les derniers événements de votre classe.",
    noActivities: "Aucune activité récente pour le moment.",
    poll_vote: "Participation à un vote",
    peer_assessment_submitted: "Évaluation entre élèves",
    course_created: "Nouveau cours créé",
    poll_opened: "Nouveau vote ouvert",
    evaluation_opened: "Nouvelle évaluation ouverte",
    meeting_scheduled: "Réunion programmée",
    grade_released: "Résultat publié",
    vote_cast: "Un élève a participé à un vote",
    peer_assessment: "Évaluation entre élèves",
    evaluation_performance: "Résultat d'évaluation",
    meeting_attendance: "Présence à une réunion",
    classActivity: "Activité de la classe",
    secure: "Espace sécurisé",
    student: "Élève",
    teacher: "Enseignant",
    totalParticipation: "Participations récompensées",
    xpInfo: "Les points sont attribués automatiquement selon les activités réalisées.",
    unavailable: "Données temporairement indisponibles.",
    back: "Retour",
  },
  en: {
    title: "Activities",
    subtitle: "Track your progress and discover the most active students.",
    dashboard: "Dashboard",
    profile: "My profile",
    notifications: "Notifications",
    loading: "Loading activities...",
    loadError: "Unable to load your information.",
    retry: "Try again",
    chooseClass: "Choose a class",
    noClasses: "No classes available yet.",
    noClassesDesc: "Join a class to discover its activities and leaderboard.",
    joinClass: "Join a class",
    myXP: "My XP points",
    earnedPoints: "Points earned in this class",
    leaderboard: "Leaderboard",
    topThree: "The 3 most active students",
    first: "1st",
    second: "2nd",
    third: "3rd",
    points: "XP",
    noLeaderboard: "No students in the leaderboard yet.",
    yourPosition: "Your position",
    inTopThree: "You are in the Top 3!",
    outsideTopThree: "Keep participating to reach the Top 3.",
    notStudent: "Teacher space",
    teacherDesc: "View the leaderboard and activities in your classes.",
    adminTitle: "Administrator space",
    adminDesc: "Class leaderboards are currently available to students and teachers.",
    recentActivities: "Recent activities",
    recentDesc: "Discover the latest events in your class.",
    noActivities: "No recent activities yet.",
    poll_vote: "Participated in a poll",
    peer_assessment_submitted: "Peer assessment",
    course_created: "New course created",
    poll_opened: "New poll opened",
    evaluation_opened: "New evaluation opened",
    meeting_scheduled: "Meeting scheduled",
    grade_released: "Result published",
    vote_cast: "A student participated in a poll",
    peer_assessment: "Peer assessment",
    evaluation_performance: "Evaluation result",
    meeting_attendance: "Meeting attendance",
    classActivity: "Class activity",
    secure: "Secure space",
    student: "Student",
    teacher: "Teacher",
    totalParticipation: "Rewarded participations",
    xpInfo: "Points are awarded automatically based on completed activities.",
    unavailable: "Data is temporarily unavailable.",
    back: "Back",
  },
  ar: {
    title: "الأنشطة",
    subtitle: "تابع تقدمك واكتشف أكثر التلاميذ نشاطاً.",
    dashboard: "لوحة التحكم",
    profile: "ملفي الشخصي",
    notifications: "الإشعارات",
    loading: "جار تحميل الأنشطة...",
    loadError: "تعذر تحميل معلوماتك.",
    retry: "إعادة المحاولة",
    chooseClass: "اختر قسماً",
    noClasses: "لا توجد أقسام متاحة حالياً.",
    noClassesDesc: "انضم إلى قسم لاكتشاف الأنشطة والترتيب.",
    joinClass: "الانضمام إلى قسم",
    myXP: "نقاط XP الخاصة بي",
    earnedPoints: "النقاط التي حصلت عليها في هذا القسم",
    leaderboard: "الترتيب",
    topThree: "أكثر ثلاثة تلاميذ نشاطاً",
    first: "الأول",
    second: "الثاني",
    third: "الثالث",
    points: "XP",
    noLeaderboard: "لا يوجد تلاميذ في الترتيب حالياً.",
    yourPosition: "موقعك",
    inTopThree: "أنت ضمن أفضل ثلاثة!",
    outsideTopThree: "واصل المشاركة للوصول إلى أفضل ثلاثة.",
    notStudent: "فضاء الأستاذ",
    teacherDesc: "اطلع على ترتيب وأنشطة أقسامك.",
    adminTitle: "فضاء المسؤول",
    adminDesc: "الترتيب متاح حالياً للتلاميذ والأساتذة.",
    recentActivities: "الأنشطة الأخيرة",
    recentDesc: "اكتشف آخر الأحداث في قسمك.",
    noActivities: "لا توجد أنشطة حديثة حالياً.",
    poll_vote: "المشاركة في تصويت",
    peer_assessment_submitted: "تقييم بين التلاميذ",
    course_created: "تم إنشاء درس جديد",
    poll_opened: "تم فتح تصويت جديد",
    evaluation_opened: "تم فتح تقييم جديد",
    meeting_scheduled: "تمت برمجة اجتماع",
    grade_released: "تم نشر نتيجة",
    vote_cast: "شارك أحد التلاميذ في تصويت",
    peer_assessment: "تقييم بين التلاميذ",
    evaluation_performance: "نتيجة التقييم",
    meeting_attendance: "الحضور في اجتماع",
    classActivity: "نشاط القسم",
    secure: "فضاء آمن",
    student: "تلميذ",
    teacher: "أستاذ",
    totalParticipation: "المشاركات الحاصلة على نقاط",
    xpInfo: "تُمنح النقاط تلقائياً حسب الأنشطة المنجزة.",
    unavailable: "البيانات غير متاحة مؤقتاً.",
    back: "رجوع",
  },
};

const rankLabels = ["🥇", "🥈", "🥉"];

export default function ActivitiesPage() {
  const router = useRouter();
  const { language, setLanguage } = useLanguage();

  const t = translations[language];
  const isArabic = language === "ar";

  const [loading, setLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [error, setError] = useState(false);

  const [userId, setUserId] = useState("");
  const [role, setRole] = useState<UserRole | null>(null);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState("");

  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [transactions, setTransactions] = useState<XPTransaction[]>([]);
  const [activities, setActivities] = useState<ActivityEvent[]>([]);
  const [dataError, setDataError] = useState(false);

  const loadPage = useCallback(async () => {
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
        .select("role")
        .eq("id", user.id)
        .single();

      if (profileError || !profile) {
        console.error("Activities profile error:", profileError);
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

      setUserId(user.id);
      setRole(userRole);

      let availableClasses: ClassItem[] = [];

      if (userRole === "student") {
        const { data: memberships, error: membershipError } =
          await supabase
            .from("class_members")
            .select("class_id")
            .eq("student_id", user.id);

        if (membershipError) {
          console.error("Activities memberships error:", membershipError);
          setError(true);
          setLoading(false);
          return;
        }

        const classIds = (memberships ?? []).map(
          (membership) => membership.class_id
        );

        if (classIds.length > 0) {
          const { data: classroomData, error: classError } = await supabase
            .from("classes")
            .select("id, name")
            .in("id", classIds)
            .order("name", { ascending: true });

          if (classError) {
            console.error("Activities classes error:", classError);
            setError(true);
            setLoading(false);
            return;
          }

          availableClasses = classroomData ?? [];
        }
      } else if (userRole === "teacher") {
        const { data: classroomData, error: classError } = await supabase
          .from("classes")
          .select("id, name")
          .eq("teacher_id", user.id)
          .order("name", { ascending: true });

        if (classError) {
          console.error("Activities teacher classes error:", classError);
          setError(true);
          setLoading(false);
          return;
        }

        availableClasses = classroomData ?? [];
      }

      setClasses(availableClasses);

      setSelectedClassId((previous) => {
        if (availableClasses.some((item) => item.id === previous)) {
          return previous;
        }

        return availableClasses[0]?.id ?? "";
      });

      setLoading(false);
    } catch (err) {
      console.error("Activities page error:", err);
      setError(true);
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const task = window.setTimeout(() => {
      void loadPage();
    }, 0);

    return () => window.clearTimeout(task);
  }, [loadPage]);

  const loadClassData = useCallback(async () => {
    if (!selectedClassId || !userId) return;

    setDataLoading(true);
    setDataError(false);

    try {
      const [leaderboardResult, xpResult, activityResult] =
        await Promise.all([
          supabase.rpc("get_class_xp_leaderboard", {
            target_class_id: selectedClassId,
          }),

          supabase
            .from("student_xp_transactions")
            .select("id, event_type, points, created_at")
            .eq("class_id", selectedClassId)
            .eq("student_id", userId)
            .order("created_at", { ascending: false }),

          supabase
            .from("activity_events")
            .select("id, class_id, event_type, title, created_at")
            .eq("class_id", selectedClassId)
            .order("created_at", { ascending: false })
            .limit(8),
        ]);

      if (leaderboardResult.error) {
        console.error(
          "Activities leaderboard error:",
          leaderboardResult.error
        );
        setLeaderboard([]);
        setDataError(true);
      } else {
        setLeaderboard(
          (leaderboardResult.data ?? []) as LeaderboardRow[]
        );
      }

      if (xpResult.error) {
        console.error("Activities XP error:", xpResult.error);
        setTransactions([]);
        setDataError(true);
      } else {
        setTransactions((xpResult.data ?? []) as XPTransaction[]);
      }

      if (activityResult.error) {
        console.error("Activities feed error:", activityResult.error);
        setActivities([]);
        setDataError(true);
      } else {
        setActivities((activityResult.data ?? []) as ActivityEvent[]);
      }
    } catch (err) {
      console.error("Activities class data error:", err);
      setDataError(true);
      setLeaderboard([]);
      setTransactions([]);
      setActivities([]);
    } finally {
      setDataLoading(false);
    }
  }, [selectedClassId, userId]);

  useEffect(() => {
    if (!selectedClassId || !userId) return;

    let cancelled = false;

    const task = window.setTimeout(() => {
      if (!cancelled) void loadClassData();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(task);
    };
  }, [selectedClassId, userId, loadClassData]);

  const totalXP = transactions.reduce(
    (total, transaction) => total + Number(transaction.points || 0),
    0
  );

  const myRank = leaderboard.findIndex(
    (item) => item.student_id === userId
  );

  const participationCount = transactions.length;

  const selectedClass = classes.find(
    (item) => item.id === selectedClassId
  );

  function getStudentName(item: LeaderboardRow) {
    const fullName = [item.first_name, item.last_name]
      .filter(Boolean)
      .join(" ")
      .trim();

    return fullName || "PULSE Student";
  }

  function getInitials(item: LeaderboardRow) {
    return [item.first_name, item.last_name]
      .filter(Boolean)
      .map((part) => part?.charAt(0).toUpperCase())
      .join("") || "P";
  }

  function getEventLabel(eventType: string) {
    return (
      translations[language][
        eventType as keyof (typeof translations)["fr"]
      ] || t.classActivity
    );
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleString(
      language === "ar" ? "ar-MA" : language === "fr" ? "fr-FR" : "en-GB",
      {
        dateStyle: "medium",
        timeStyle: "short",
      }
    );
  }

  if (loading) {
    return (
      <main
        dir={isArabic ? "rtl" : "ltr"}
        className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#090D18] px-5 text-white"
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-fuchsia-400/20 bg-fuchsia-500/10 text-3xl">
          🏆
        </div>

        <div className="text-center">
          <h1 className="text-2xl font-black tracking-[0.18em]">
            PULSE<span className="text-violet-400">.</span>
          </h1>
          <p className="mt-2 text-sm text-slate-400">{t.loading}</p>
        </div>

        <div className="h-1 w-40 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-fuchsia-400" />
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

        <h2 className="text-xl font-bold">{t.loadError}</h2>

        <button
          type="button"
          onClick={() => void loadPage()}
          className="min-h-11 rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold transition hover:bg-violet-500"
        >
          {t.retry}
        </button>
      </main>
    );
  }

  return (
    <main
      dir={isArabic ? "rtl" : "ltr"}
      className="min-h-screen bg-[#090D18] text-slate-100"
    >
      <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-9 lg:py-9">
        {/* Header */}
        <header className="mb-8 flex flex-col justify-between gap-5 border-b border-white/[0.07] pb-6 sm:flex-row sm:items-center">
          <div>
            <Link
              href="/dashboard"
              className="mb-4 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-violet-300"
            >
              <span>{isArabic ? "→" : "←"}</span>
              {t.dashboard}
            </Link>

            <p className="mb-2 text-xs font-semibold tracking-[0.18em] text-fuchsia-300">
              PULSE · GAMIFICATION
            </p>

            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              {t.title}
              <span className="text-fuchsia-400">.</span>
            </h1>

            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">
              {t.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/profile"
              className="flex min-h-10 items-center gap-2 rounded-xl border border-white/[0.09] bg-[#111A2B] px-3.5 text-sm text-slate-300 transition hover:border-violet-400/30 hover:text-white"
            >
              <span>👤</span>
              {t.profile}
            </Link>

            <Link
              href="/notifications"
              className="flex min-h-10 items-center gap-2 rounded-xl border border-white/[0.09] bg-[#111A2B] px-3.5 text-sm text-slate-300 transition hover:border-violet-400/30 hover:text-white"
            >
              <span>🔔</span>
              {t.notifications}
            </Link>

            <select
              value={language}
              onChange={(event) =>
                setLanguage(event.target.value as Language)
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

        {/* Admin notice */}
        {role === "admin" && (
          <section className="mb-7 rounded-2xl border border-violet-400/20 bg-violet-500/[0.07] p-5">
            <div className="flex items-start gap-3">
              <span className="text-2xl">⚙️</span>
              <div>
                <h2 className="font-semibold text-white">{t.adminTitle}</h2>
                <p className="mt-1 text-sm leading-6 text-slate-400">
                  {t.adminDesc}
                </p>
              </div>
            </div>
          </section>
        )}

        {role === "teacher" && (
          <section className="mb-7 rounded-2xl border border-violet-400/20 bg-violet-500/[0.07] p-5">
            <div className="flex items-start gap-3">
              <span className="text-2xl">👨‍🏫</span>
              <div>
                <h2 className="font-semibold text-white">{t.notStudent}</h2>
                <p className="mt-1 text-sm text-slate-400">
                  {t.teacherDesc}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Class selector */}
        {role !== "admin" && classes.length > 0 && (
          <section className="mb-7 flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#111A2B] p-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                {t.chooseClass}
              </p>
              <h2 className="mt-1 font-bold text-white">
                {selectedClass?.name ?? "PULSE"}
              </h2>
            </div>

            <select
              value={selectedClassId}
              onChange={(event) => setSelectedClassId(event.target.value)}
              aria-label={t.chooseClass}
              className="min-h-11 w-full rounded-xl border border-white/10 bg-[#0D1424] px-4 text-sm text-white outline-none transition focus:border-fuchsia-400 sm:w-auto sm:min-w-[230px]"
            >
              {classes.map((classroom) => (
                <option key={classroom.id} value={classroom.id}>
                  {classroom.name}
                </option>
              ))}
            </select>
          </section>
        )}

        {/* Empty state */}
        {role !== "admin" && classes.length === 0 && (
          <section className="rounded-2xl border border-dashed border-white/10 bg-[#111A2B] px-6 py-12 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-500/10 text-3xl">
              🏫
            </div>

            <h2 className="mt-5 text-lg font-bold text-white">
              {t.noClasses}
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">
              {t.noClassesDesc}
            </p>

            {role === "student" && (
              <Link
                href="/join-class"
                className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white transition hover:bg-violet-500"
              >
                {t.joinClass}
              </Link>
            )}
          </section>
        )}

        {/* Main content */}
        {selectedClassId && role !== "admin" && (
          <>
            {dataError && (
              <div
                role="status"
                className="mb-6 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-3 text-sm text-amber-200"
              >
                {t.unavailable}
              </div>
            )}

            {/* XP summary */}
            {role === "student" && (
              <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <article className="relative overflow-hidden rounded-2xl border border-fuchsia-400/20 bg-gradient-to-br from-[#28163B] to-[#151A2D] p-5 sm:p-6">
                  <div className="absolute -end-8 -top-8 h-36 w-36 rounded-full bg-fuchsia-500/10 blur-2xl" />

                  <div className="relative">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-fuchsia-200">
                        {t.myXP}
                      </p>
                      <span className="text-2xl">⚡</span>
                    </div>

                    <div className="mt-5 flex items-baseline gap-2">
                      <span className="text-5xl font-black tracking-tight text-white">
                        {dataLoading ? "—" : totalXP.toLocaleString()}
                      </span>
                      <span className="text-sm font-bold text-fuchsia-300">
                        XP
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-slate-400">
                      {t.earnedPoints}
                    </p>
                  </div>
                </article>

                <article className="rounded-2xl border border-white/[0.08] bg-[#111A2B] p-5 sm:p-6">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-300">
                      {t.totalParticipation}
                    </p>
                    <span className="text-2xl">🎯</span>
                  </div>

                  <div className="mt-5 text-4xl font-black text-white">
                    {dataLoading ? "—" : participationCount}
                  </div>

                  <p className="mt-2 text-xs text-slate-500">
                    {t.xpInfo}
                  </p>
                </article>
              </section>
            )}

            {/* Leaderboard */}
            <section className="mb-8">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="mb-1.5 text-[10px] font-bold tracking-[0.18em] text-fuchsia-300">
                    PULSE · RANKING
                  </p>
                  <h2 className="text-2xl font-bold text-white">
                    {t.leaderboard}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {t.topThree}
                  </p>
                </div>

                <span className="rounded-full border border-fuchsia-400/15 bg-fuchsia-400/[0.06] px-3 py-1.5 text-xs font-semibold text-fuchsia-200">
                  🏆 TOP 3
                </span>
              </div>

              {dataLoading ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {[1, 2, 3].map((item) => (
                    <div
                      key={item}
                      className="h-48 animate-pulse rounded-2xl border border-white/[0.06] bg-[#111A2B]"
                    />
                  ))}
                </div>
              ) : leaderboard.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {leaderboard.map((item, index) => {
                    const isMe = item.student_id === userId;

                    return (
                      <article
                        key={item.student_id}
                        className={`relative overflow-hidden rounded-2xl border p-5 transition ${
                          isMe
                            ? "border-fuchsia-400/35 bg-gradient-to-br from-[#291A3A] to-[#151A2D]"
                            : "border-white/[0.08] bg-[#111A2B]"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-3xl">
                            {rankLabels[index]}
                          </span>

                          <span className="text-xs font-bold text-slate-500">
                            {index === 0
                              ? t.first
                              : index === 1
                                ? t.second
                                : t.third}
                          </span>
                        </div>

                        <div className="mt-5 flex items-center gap-3">
                          <div
                            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${
                              isMe
                                ? "border-fuchsia-300/30 bg-fuchsia-400/15 text-fuchsia-100"
                                : "border-white/10 bg-white/[0.05] text-slate-200"
                            }`}
                          >
                            {getInitials(item)}
                          </div>

                          <div className="min-w-0">
                            <h3 className="truncate font-bold text-white">
                              {getStudentName(item)}
                            </h3>

                            {isMe && (
                              <span className="text-[11px] font-semibold text-fuchsia-300">
                                {t.yourPosition}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-5 flex items-baseline gap-2 border-t border-white/[0.07] pt-4">
                          <span className="text-3xl font-black text-white">
                            {Number(item.total_xp).toLocaleString()}
                          </span>
                          <span className="text-xs font-bold text-fuchsia-300">
                            XP
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-white/10 bg-[#111A2B] px-6 py-10 text-center">
                  <div className="text-3xl">🏆</div>
                  <p className="mt-3 text-sm text-slate-400">
                    {t.noLeaderboard}
                  </p>
                </div>
              )}
            </section>

            {/* Student position */}
            {role === "student" && !dataLoading && (
              <section className="mb-8 rounded-2xl border border-violet-400/15 bg-violet-500/[0.06] p-5">
                <div className="flex items-start gap-3">
                  <span className="text-2xl">🎯</span>
                  <div>
                    <h3 className="font-bold text-white">
                      {t.yourPosition}
                    </h3>
                    <p className="mt-1 text-sm text-slate-400">
                      {myRank >= 0
                        ? t.inTopThree
                        : t.outsideTopThree}
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* Recent class activities */}
            <section>
              <div className="mb-5">
                <p className="mb-1.5 text-[10px] font-bold tracking-[0.18em] text-violet-300">
                  PULSE · LIVE
                </p>
                <h2 className="text-2xl font-bold text-white">
                  {t.recentActivities}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {t.recentDesc}
                </p>
              </div>

              <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111A2B]">
                {dataLoading ? (
                  <div className="space-y-4 p-5">
                    {[1, 2, 3].map((item) => (
                      <div
                        key={item}
                        className="h-12 animate-pulse rounded-xl bg-white/[0.04]"
                      />
                    ))}
                  </div>
                ) : activities.length > 0 ? (
                  <div className="divide-y divide-white/[0.06]">
                    {activities.map((activity) => (
                      <article
                        key={activity.id}
                        className="flex items-start gap-3 px-4 py-4 sm:px-5"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/15 bg-violet-500/[0.08] text-lg">
                          {activity.event_type === "vote_cast"
                            ? "🗳️"
                            : activity.event_type === "course_created"
                              ? "📚"
                              : activity.event_type === "grade_released"
                                ? "⭐"
                                : activity.event_type === "meeting_scheduled"
                                  ? "🎥"
                                  : activity.event_type === "evaluation_opened"
                                    ? "📝"
                                    : activity.event_type === "poll_opened"
                                      ? "📊"
                                      : "✨"}
                        </div>

                        <div className="min-w-0 flex-1">
                          <h3 className="break-words text-sm font-semibold text-slate-200">
                            {activity.title || getEventLabel(activity.event_type)}
                          </h3>

                          <p className="mt-1 text-xs text-slate-500">
                            {getEventLabel(activity.event_type)}
                          </p>
                        </div>

                        <time className="shrink-0 text-[10px] text-slate-500 sm:text-xs">
                          {formatDate(activity.created_at)}
                        </time>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="px-6 py-10 text-center">
                    <div className="text-3xl">📭</div>
                    <p className="mt-3 text-sm text-slate-400">
                      {t.noActivities}
                    </p>
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        <footer className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/[0.07] py-6 text-center sm:flex-row sm:text-start">
          <p className="text-[11px] tracking-wide text-slate-600">
            PULSE · LEARN. SHARE. VOTE.
          </p>
          <p className="text-[11px] text-slate-600">{t.secure}</p>
        </footer>
      </div>
    </main>
  );
}
