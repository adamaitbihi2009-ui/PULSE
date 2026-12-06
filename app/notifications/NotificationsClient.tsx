
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";

type Notice = {
  id: string;
  event_type: string;
  title: string;
  body: string;
  href: string;
  created_at: string;
  read_at: string | null;
};

const text: Record<Language, Record<string, string>> = {
  fr: {
    title: "Notifications",
    subtitle: "Les nouveautés de vos classes et de vos cours.",
    back: "Tableau de bord",
    loading: "Chargement…",
    error: "Impossible de charger vos notifications.",
    retry: "Réessayer",
    empty: "Vous êtes à jour. Aucune notification pour le moment.",
    markAll: "Tout marquer comme lu",
    markRead: "Marquer comme lue",
    course_created: "Nouveau cours",
    poll_opened: "Un vote est ouvert",
    vote_cast: "Nouveau vote",
    evaluation_opened: "Une évaluation est ouverte",
    peer_assessment_submitted: "Nouvelle évaluation entre élèves",
    meeting_scheduled: "Une réunion est planifiée",
    grade_released: "Une note a été publiée",
    unread: "Non lue",
    read: "Lue",
  },
  en: {
    title: "Notifications",
    subtitle: "Updates from your classes and courses.",
    back: "Dashboard",
    loading: "Loading…",
    error: "Your notifications could not be loaded.",
    retry: "Try again",
    empty: "You are all caught up. No notifications yet.",
    markAll: "Mark all as read",
    markRead: "Mark as read",
    course_created: "New course",
    poll_opened: "A poll is open",
    vote_cast: "New vote",
    evaluation_opened: "An evaluation is open",
    peer_assessment_submitted: "New peer assessment",
    meeting_scheduled: "A meeting is scheduled",
    grade_released: "A grade was published",
    unread: "Unread",
    read: "Read",
  },
  ar: {
    title: "الإشعارات",
    subtitle: "آخر المستجدات في أقسامك ودروسك.",
    back: "لوحة التحكم",
    loading: "جارٍ التحميل…",
    error: "تعذّر تحميل إشعاراتك.",
    retry: "إعادة المحاولة",
    empty: "أنت على اطلاع. لا توجد إشعارات حاليًا.",
    markAll: "تحديد الكل كمقروء",
    markRead: "تحديد كمقروء",
    course_created: "درس جديد",
    poll_opened: "بدأ تصويت",
    vote_cast: "تصويت جديد",
    evaluation_opened: "بدأ تقييم",
    peer_assessment_submitted: "تقييم جديد بين التلاميذ",
    meeting_scheduled: "موعد اجتماع جديد",
    grade_released: "تم نشر درجة",
    unread: "غير مقروء",
    read: "مقروء",
  },
};

function getSafeHref(href: string): string {
  if (
    !href.startsWith("/") ||
    href.startsWith("//") ||
    href.includes("\\") ||
    /[\u0000-\u001F]/.test(href)
  ) {
    return "/dashboard";
  }

  return href;
}

export default function NotificationsClient() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = text[language];

  const [items, setItems] = useState<Notice[]>([]);
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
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

      setUserId(user.id);

      const { data, error: queryError } = await supabase
        .from("notifications")
        .select("id,event_type,title,body,href,created_at,read_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100);

      if (queryError) throw queryError;

      setItems((data ?? []) as Notice[]);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const task = window.setTimeout(() => {
      void load();
    }, 0);

    return () => window.clearTimeout(task);
  }, [load]);

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void load();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, load]);

  async function markRead(item: Notice) {
    if (busy) return;

    const destination = getSafeHref(item.href);

    if (item.read_at) {
      router.push(destination);
      return;
    }

    setBusy(true);
    setError(false);

    try {
      const { error: updateError } = await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", item.id)
        .eq("user_id", userId);

      if (updateError) throw updateError;

      setItems((current) =>
        current.map((notice) =>
          notice.id === item.id
            ? { ...notice, read_at: new Date().toISOString() }
            : notice
        )
      );

      router.push(destination);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function markAllRead() {
    if (busy || !userId) return;

    setBusy(true);
    setError(false);

    try {
      const { error: updateError } = await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("user_id", userId)
        .is("read_at", null);

      if (updateError) throw updateError;

      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const unreadCount = items.filter((item) => !item.read_at).length;

  const dateLocale =
    language === "fr"
      ? "fr-FR"
      : language === "ar"
        ? "ar"
        : "en-US";

  return (
    <main
      dir={language === "ar" ? "rtl" : "ltr"}
      className="min-h-screen bg-[#080d1c] px-4 py-8 text-white sm:px-6 lg:px-10"
    >
      <div className="mx-auto max-w-4xl">
        <Link
          href="/dashboard"
          className="text-sm font-medium text-violet-300 hover:text-white"
        >
          ← {t.back}
        </Link>

        <header className="mt-7 flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-violet-400/15 bg-gradient-to-br from-violet-950/70 via-[#17182e] to-[#111a30] p-6 sm:p-8">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-violet-200">
              PULSE
            </p>

            <h1 className="mt-3 text-3xl font-bold">{t.title}</h1>

            <p className="mt-2 text-sm leading-6 text-slate-300">
              {t.subtitle}
            </p>

            <p className="mt-3 text-xs text-violet-200">
              {unreadCount} {t.unread}
            </p>
          </div>

          <button
            type="button"
            disabled={!unreadCount || busy || loading}
            onClick={() => void markAllRead()}
            className="min-h-10 rounded-xl border border-white/10 px-4 text-sm text-violet-100 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t.markAll}
          </button>
        </header>

        {loading ? (
          <p role="status" className="mt-6 text-slate-300">
            {t.loading}
          </p>
        ) : error ? (
          <section
            role="alert"
            className="mt-6 rounded-2xl border border-red-400/20 bg-red-400/5 p-5"
          >
            <p>{t.error}</p>

            <button
              type="button"
              onClick={() => void load()}
              className="mt-3 rounded-lg border border-white/15 px-4 py-2 text-sm transition hover:bg-white/5"
            >
              {t.retry}
            </button>
          </section>
        ) : !items.length ? (
          <p className="mt-6 rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-400">
            {t.empty}
          </p>
        ) : (
          <ul className="mt-6 space-y-3">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void markRead(item)}
                  className={`w-full rounded-2xl border p-5 text-start transition disabled:cursor-wait disabled:opacity-60 ${
                    item.read_at
                      ? "border-white/5 bg-[#111a30]"
                      : "border-violet-300/20 bg-violet-500/[0.07] hover:border-violet-300/40"
                  }`}
                >
                  <span className="flex flex-wrap items-center justify-between gap-3">
                    <span className="font-semibold">
                      {t[item.event_type] ?? item.title}
                    </span>

                    <span className="text-xs text-slate-400">
                      {Number.isNaN(Date.parse(item.created_at))
                        ? ""
                        : new Intl.DateTimeFormat(dateLocale, {
                            dateStyle: "medium",
                            timeStyle: "short",
                          }).format(new Date(item.created_at))}
                    </span>
                  </span>

                  <span className="mt-2 block text-sm leading-6 text-slate-300">
                    {item.body}
                  </span>

                  <span className="mt-3 block text-xs text-violet-200">
                    {item.read_at ? t.read : t.markRead}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
