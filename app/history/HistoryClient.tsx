"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";

type EventType = "course_created" | "poll_opened" | "vote_cast" | "evaluation_opened" | "peer_assessment_submitted" | "meeting_scheduled" | "grade_released";
type EventItem = { id: string; class_id: string; event_type: EventType; title: string; created_at: string };
type Classroom = { id: string; name: string };
const text: Record<Language, Record<string, string>> = {
  fr: { title: "Historique", subtitle: "Retrouvez les activités récentes de vos classes.", back: "Tableau de bord", loading: "Chargement de l’historique…", error: "L’historique n’a pas pu être chargé.", retry: "Réessayer", empty: "Aucune activité enregistrée pour le moment.", search: "Rechercher une activité", all: "Toutes les activités", class: "Toutes les classes", course_created: "Nouveau cours", poll_opened: "Vote ouvert", evaluation_opened: "Évaluation ouverte", meeting_scheduled: "Réunion planifiée", grade_released: "Note publiée", refresh: "Actualiser" },
  en: { title: "Activity history", subtitle: "Review recent activity from your classes.", back: "Dashboard", loading: "Loading activity…", error: "Activity history could not be loaded.", retry: "Try again", empty: "No activity has been recorded yet.", search: "Search activity", all: "All activity", class: "All classes", course_created: "New course", poll_opened: "Poll opened", evaluation_opened: "Evaluation opened", meeting_scheduled: "Meeting scheduled", grade_released: "Grade released", refresh: "Refresh" },
  ar: { title: "سجل الأنشطة", subtitle: "راجع أحدث الأنشطة في أقسامك.", back: "لوحة التحكم", loading: "جارٍ تحميل الأنشطة…", error: "تعذّر تحميل سجل الأنشطة.", retry: "إعادة المحاولة", empty: "لا توجد أنشطة مسجلة حاليًا.", search: "البحث في الأنشطة", all: "كل الأنشطة", class: "كل الأقسام", course_created: "درس جديد", poll_opened: "بدأ تصويت", evaluation_opened: "بدأ تقييم", meeting_scheduled: "موعد اجتماع", grade_released: "نُشرت درجة", refresh: "تحديث" },
};
const eventLabels: Record<Language, Partial<Record<EventType, string>>> = {
  fr: { vote_cast: "Participation à un vote", peer_assessment_submitted: "Évaluation entre élèves envoyée" },
  en: { vote_cast: "Poll participation", peer_assessment_submitted: "Peer assessment submitted" },
  ar: { vote_cast: "المشاركة في تصويت", peer_assessment_submitted: "إرسال تقييم بين الطلاب" },
};

export default function HistoryClient() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = text[language];
  const [events, setEvents] = useState<EventItem[]>([]);
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [eventFilter, setEventFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError(false);
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) { router.replace("/login"); return; }
      const { data, error: eventError } = await supabase.from("activity_events")
        .select("id,class_id,event_type,title,created_at").order("created_at", { ascending: false }).limit(200);
      if (eventError) throw eventError;
      const rows = (data ?? []) as EventItem[];
      setEvents(rows);
      const classIds = [...new Set(rows.map((row) => row.class_id))];
      if (classIds.length) {
        const { data: classRows, error: classError } = await supabase.from("classes")
          .select("id,name").in("id", classIds);
        if (classError) throw classError;
        setClasses((classRows ?? []) as Classroom[]);
      } else setClasses([]);
    } catch { setError(true); }
    finally { setLoading(false); }
  }, [router]);

  useEffect(() => {
    const task = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(task);
  }, [load]);

  const className = useMemo(() => Object.fromEntries(classes.map((item) => [item.id, item.name])), [classes]);
  const visibleEvents = events.filter((event) => {
    const matchesText = `${event.title} ${className[event.class_id] ?? ""}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
    return matchesText && (!eventFilter || event.event_type === eventFilter) && (!classFilter || event.class_id === classFilter);
  });
  const eventTypes: EventType[] = ["course_created", "poll_opened", "vote_cast", "evaluation_opened", "peer_assessment_submitted", "meeting_scheduled", "grade_released"];
  return <main dir={language === "ar" ? "rtl" : "ltr"} className="min-h-screen bg-[#080d1c] px-4 py-8 text-white sm:px-6 lg:px-10"><div className="mx-auto max-w-5xl">
    <Link href="/dashboard" className="text-sm font-medium text-violet-300 hover:text-white">← {t.back}</Link>
    <header className="mt-7 flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-violet-400/15 bg-gradient-to-br from-violet-950/70 via-[#17182e] to-[#111a30] p-6 sm:p-8"><div><p className="text-xs font-semibold tracking-[0.2em] text-violet-200">PULSE</p><h1 className="mt-3 text-3xl font-bold">{t.title}</h1><p className="mt-2 text-sm leading-6 text-slate-300">{t.subtitle}</p></div><button type="button" onClick={() => void load()} disabled={loading} className="min-h-10 rounded-xl border border-white/10 px-4 text-sm text-violet-100 hover:bg-white/5 disabled:opacity-50">{t.refresh}</button></header>
    <section className="mt-5 grid gap-3 rounded-2xl border border-white/10 bg-[#111a30] p-4 sm:grid-cols-3"><label className="text-xs font-medium text-slate-400">{t.search}<input value={query} onChange={(event) => setQuery(event.target.value)} className="mt-2 min-h-10 w-full rounded-lg border border-white/10 bg-[#080d1c] px-3 text-sm text-white" /></label><label className="text-xs font-medium text-slate-400">{t.all}<select value={eventFilter} onChange={(event) => setEventFilter(event.target.value)} className="mt-2 min-h-10 w-full rounded-lg border border-white/10 bg-[#080d1c] px-3 text-sm text-white"><option value="">{t.all}</option>{eventTypes.map((type) => <option key={type} value={type}>{t[type] ?? eventLabels[language][type] ?? type}</option>)}</select></label><label className="text-xs font-medium text-slate-400">{t.class}<select value={classFilter} onChange={(event) => setClassFilter(event.target.value)} className="mt-2 min-h-10 w-full rounded-lg border border-white/10 bg-[#080d1c] px-3 text-sm text-white"><option value="">{t.class}</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></section>
    {loading ? <p role="status" className="mt-6 text-slate-300">{t.loading}</p> : error ? <section role="alert" className="mt-6 rounded-2xl border border-red-400/20 bg-red-400/5 p-5"><p>{t.error}</p><button type="button" onClick={() => void load()} className="mt-3 rounded-lg border border-white/15 px-4 py-2 text-sm">{t.retry}</button></section> : !visibleEvents.length ? <p className="mt-6 rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-400">{t.empty}</p> : <ol className="mt-6 space-y-3">{visibleEvents.map((event) => <li key={event.id} className="grid grid-cols-[auto_1fr] gap-3 rounded-2xl border border-white/10 bg-[#111a30] p-5"><span aria-hidden="true" className="mt-1 h-3 w-3 rounded-full bg-violet-400 ring-4 ring-violet-500/10" /><div className="min-w-0"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{t[event.event_type] ?? eventLabels[language][event.event_type] ?? event.event_type}</h2><time dateTime={event.created_at} className="text-xs text-slate-500">{new Intl.DateTimeFormat(language === "fr" ? "fr-FR" : language === "ar" ? "ar" : "en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.created_at))}</time></div><p className="mt-1 break-words text-sm text-slate-300">{event.title}</p><p className="mt-2 text-xs text-slate-500">{className[event.class_id] ?? ""}</p></div></li>)}</ol>}
  </div></main>;
}
