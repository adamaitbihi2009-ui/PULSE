"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";

type Role = "student" | "teacher" | "admin";
type ClassItem = { id: string; name: string };
type Poll = {
  id: string;
  class_id: string;
  title: string;
  question: string;
  description: string | null;
  status: "draft" | "open" | "closed";
  hide_results_until_closed: boolean;
  created_at: string;
};
type Option = { id: string; poll_id: string; label: string; position: number };
type Result = { option_id: string; option_label: string; vote_count: number };

const copy: Record<Language, Record<string, string>> = {
  fr: {
    title: "Votes et sondages", subtitle: "Créez des sondages de classe et participez en direct.",
    back: "Tableau de bord", loading: "Chargement des sondages…", retry: "Réessayer",
    error: "Les sondages n’ont pas pu être chargés. Vérifiez que la migration Votes est déployée et réessayez.",
    classesError: "Aucune classe accessible pour créer un sondage.", empty: "Aucun sondage disponible pour le moment.",
    create: "Créer un sondage", createTitle: "Nouveau sondage", titleLabel: "Titre", question: "Question",
    description: "Description (facultative)", chooseClass: "Choisir une classe", options: "Choix de réponse",
    optionPlaceholder: "Option", addOption: "Ajouter un choix", hide: "Masquer les résultats jusqu’à la clôture",
    save: "Créer le brouillon", cancel: "Annuler", missing: "Renseignez un titre, une question et au moins deux choix.",
    createError: "Le sondage n’a pas pu être créé. Vérifiez les accès et réessayez.", created: "Brouillon créé.",
    draft: "Brouillon", open: "En cours", closed: "Terminé", start: "Lancer le vote", close: "Clore le vote",
    results: "Résultats", resultsHidden: "Les résultats seront visibles à la clôture du vote.",
    vote: "Voter", voted: "Votre vote a été enregistré.", alreadyVoted: "Vous avez déjà voté.",
    voteError: "Votre vote n’a pas pu être enregistré. Le vote est peut-être déjà clôturé.",
    noOptions: "Aucun choix disponible.", classLabel: "Classe", votes: "votes", count: "participants",
    statusError: "Le statut du sondage n’a pas pu être modifié.", closeCreate: "Fermer", noClasses: "Créez d’abord une classe pour lancer un sondage.",
    selectPoll: "Choisissez un sondage pour voir les détails.", refresh: "Actualiser",
  },
  en: {
    title: "Votes and polls", subtitle: "Create class polls and take part in real time.",
    back: "Dashboard", loading: "Loading polls…", retry: "Try again",
    error: "Polls could not be loaded. Check that the voting migration is deployed, then try again.",
    classesError: "No accessible classes are available for creating a poll.", empty: "There are no polls to show yet.",
    create: "Create a poll", createTitle: "New poll", titleLabel: "Title", question: "Question",
    description: "Description (optional)", chooseClass: "Choose a class", options: "Answer options",
    optionPlaceholder: "Option", addOption: "Add option", hide: "Hide results until the poll closes",
    save: "Create draft", cancel: "Cancel", missing: "Enter a title, question, and at least two options.",
    createError: "The poll could not be created. Check your access and try again.", created: "Draft created.",
    draft: "Draft", open: "Live", closed: "Ended", start: "Start voting", close: "Close vote",
    results: "Results", resultsHidden: "Results will appear when voting closes.",
    vote: "Vote", voted: "Your vote was recorded.", alreadyVoted: "You have already voted.",
    voteError: "Your vote could not be recorded. Voting may already be closed.",
    noOptions: "No options are available.", classLabel: "Class", votes: "votes", count: "participants",
    statusError: "The poll status could not be changed.", closeCreate: "Close", noClasses: "Create a class before starting a poll.",
    selectPoll: "Choose a poll to see its details.", refresh: "Refresh",
  },
  ar: {
    title: "التصويت والاستطلاعات", subtitle: "أنشئ استطلاعات للقسم وشارك فيها مباشرةً.",
    back: "لوحة التحكم", loading: "جارٍ تحميل الاستطلاعات…", retry: "إعادة المحاولة",
    error: "تعذّر تحميل الاستطلاعات. تحقق من نشر ترحيل التصويت ثم أعد المحاولة.",
    classesError: "لا توجد أقسام متاحة لإنشاء استطلاع.", empty: "لا توجد استطلاعات متاحة حاليًا.",
    create: "إنشاء استطلاع", createTitle: "استطلاع جديد", titleLabel: "العنوان", question: "السؤال",
    description: "الوصف (اختياري)", chooseClass: "اختر قسمًا", options: "خيارات الإجابة",
    optionPlaceholder: "خيار", addOption: "إضافة خيار", hide: "إخفاء النتائج حتى انتهاء التصويت",
    save: "إنشاء مسودة", cancel: "إلغاء", missing: "أدخل العنوان والسؤال وخيارين على الأقل.",
    createError: "تعذّر إنشاء الاستطلاع. تحقق من صلاحياتك ثم أعد المحاولة.", created: "تم إنشاء المسودة.",
    draft: "مسودة", open: "جارٍ", closed: "منتهٍ", start: "بدء التصويت", close: "إنهاء التصويت",
    results: "النتائج", resultsHidden: "ستظهر النتائج عند انتهاء التصويت.",
    vote: "صوّت", voted: "تم تسجيل تصويتك.", alreadyVoted: "لقد صوّت بالفعل.",
    voteError: "تعذّر تسجيل تصويتك. ربما انتهى التصويت بالفعل.",
    noOptions: "لا توجد خيارات متاحة.", classLabel: "القسم", votes: "أصوات", count: "مشاركون",
    statusError: "تعذّر تغيير حالة الاستطلاع.", closeCreate: "إغلاق", noClasses: "أنشئ قسمًا قبل إعداد استطلاع.",
    selectPoll: "اختر استطلاعًا لعرض تفاصيله.", refresh: "تحديث",
  },
};

function statusLabel(status: Poll["status"], t: Record<string, string>) {
  return status === "draft" ? t.draft : status === "open" ? t.open : t.closed;
}

export default function VotesClient() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = copy[language];
  const [role, setRole] = useState<Role | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [classNames, setClassNames] = useState<Record<string, string>>({});
  const [polls, setPolls] = useState<Poll[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [options, setOptions] = useState<Option[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [hasVoted, setHasVoted] = useState(false);
  const [choice, setChoice] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [detailError, setDetailError] = useState(false);
  const [voteMessage, setVoteMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createMessage, setCreateMessage] = useState("");
  const [classId, setClassId] = useState("");
  const [title, setTitle] = useState("");
  const [question, setQuestion] = useState("");
  const [description, setDescription] = useState("");
  const [optionLabels, setOptionLabels] = useState(["", ""]);
  const [hideResults, setHideResults] = useState(true);
  const [pendingAction, setPendingAction] = useState(false);

  const selectedPoll = useMemo(
    () => polls.find((poll) => poll.id === selectedId) ?? null,
    [polls, selectedId],
  );
  const canManage = role === "teacher" || role === "admin";
  const resultsAreVisible = Boolean(
    selectedPoll && (canManage || selectedPoll.status === "closed" || !selectedPoll.hide_results_until_closed),
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        router.replace("/login");
        return;
      }
      setUserId(user.id);
      const { data: profile, error: profileError } = await supabase
        .from("profiles").select("role").eq("id", user.id).single();
      if (profileError || !profile || !["student", "teacher", "admin"].includes(profile.role)) {
        setError(true);
        return;
      }
      const currentRole = profile.role as Role;
      setRole(currentRole);

      const { data: pollRows, error: pollsError } = await supabase
        .from("class_polls")
        .select("id,class_id,title,question,description,status,hide_results_until_closed,created_at")
        .order("created_at", { ascending: false });
      if (pollsError) throw pollsError;
      const nextPolls = (pollRows ?? []) as Poll[];
      setPolls(nextPolls);
      if (!nextPolls.length) {
        setOptions([]);
        setResults([]);
        setHasVoted(false);
      }
      setSelectedId((existing) => existing && nextPolls.some((poll) => poll.id === existing)
        ? existing
        : nextPolls[0]?.id ?? null);

      let classRows: ClassItem[] = [];
      if (currentRole === "student") {
        const { data: memberships, error: memberError } = await supabase
          .from("class_members").select("class_id").eq("student_id", user.id);
        if (memberError) throw memberError;
        const ids = [...new Set((memberships ?? []).map((row) => row.class_id as string))];
        if (ids.length) {
          const { data, error: classesError } = await supabase.from("classes")
            .select("id,name").in("id", ids).order("name");
          if (classesError) throw classesError;
          classRows = (data ?? []) as ClassItem[];
        }
      } else {
        const { data, error: classesError } = await supabase.from("classes")
          .select("id,name").order("name");
        if (classesError) throw classesError;
        classRows = (data ?? []) as ClassItem[];
      }
      setClasses(classRows);
      setClassNames(Object.fromEntries(classRows.map((item) => [item.id, item.name])));
      setClassId((current) => current || classRows[0]?.id || "");
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const task = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(task);
  }, [load]);

  const loadDetails = useCallback(async (poll: Poll) => {
    setDetailError(false);
    setVoteMessage("");
    try {
      const [{ data: optionRows, error: optionError }, { data: resultRows, error: resultError }] = await Promise.all([
        supabase.from("poll_options").select("id,poll_id,label,position")
          .eq("poll_id", poll.id).order("position"),
        supabase.rpc("get_poll_results", { target_poll_id: poll.id }),
      ]);
      if (optionError) throw optionError;
      if (resultError) throw resultError;
      setOptions((optionRows ?? []) as Option[]);
      setResults((resultRows ?? []) as Result[]);
      if (role === "student" && userId) {
        const { data: vote, error: voteError } = await supabase.from("poll_votes")
          .select("id").eq("poll_id", poll.id).eq("student_id", userId).maybeSingle();
        if (voteError) throw voteError;
        setHasVoted(Boolean(vote));
      } else {
        setHasVoted(false);
      }
    } catch {
      setDetailError(true);
      setOptions([]);
      setResults([]);
    }
  }, [role, userId]);

  useEffect(() => {
    if (!selectedPoll) return;
    const task = window.setTimeout(() => { void loadDetails(selectedPoll); }, 0);
    const channel = supabase.channel(`poll-results-${selectedPoll.id}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "poll_results", filter: `poll_id=eq.${selectedPoll.id}`,
      }, () => { void loadDetails(selectedPoll); })
      .subscribe();
    return () => { window.clearTimeout(task); void supabase.removeChannel(channel); };
  }, [selectedPoll, loadDetails]);

  async function createPoll(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateMessage("");
    const cleanOptions = optionLabels.map((label) => label.trim()).filter(Boolean);
    if (!classId || !title.trim() || !question.trim() || cleanOptions.length < 2) {
      setCreateMessage(t.missing);
      return;
    }
    if (!userId) {
      setCreateMessage(t.createError);
      return;
    }
    setCreating(true);
    try {
      const { data: pollId, error: pollError } = await supabase.rpc("create_class_poll", {
        target_class_id: classId,
        target_title: title.trim(),
        target_question: question.trim(),
        target_description: description.trim() || null,
        target_hide_results: hideResults,
        target_option_labels: cleanOptions,
      });
      if (pollError || typeof pollId !== "string") throw pollError ?? new Error("Poll creation failed");
      setCreateOpen(false);
      setTitle("");
      setQuestion("");
      setDescription("");
      setOptionLabels(["", ""]);
      setHideResults(true);
      setNotice(t.created);
      await load();
      setSelectedId(pollId);
    } catch {
      setCreateMessage(t.createError);
    } finally {
      setCreating(false);
    }
  }

  async function changeStatus(nextStatus: "open" | "closed") {
    if (!selectedPoll) return;
    setPendingAction(true);
    setVoteMessage("");
    try {
      const { error: updateError } = await supabase.from("class_polls")
        .update({ status: nextStatus }).eq("id", selectedPoll.id);
      if (updateError) throw updateError;
      await load();
    } catch {
      setVoteMessage(t.statusError);
    } finally {
      setPendingAction(false);
    }
  }

  async function submitVote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedPoll || !choice || !userId) return;
    setPendingAction(true);
    setVoteMessage("");
    const { error: voteError } = await supabase.from("poll_votes").insert({
      poll_id: selectedPoll.id,
      option_id: choice,
      student_id: userId,
    });
    if (voteError) {
      setVoteMessage(voteError.code === "23505" ? t.alreadyVoted : t.voteError);
    } else {
      setHasVoted(true);
      setVoteMessage(t.voted);
      await loadDetails(selectedPoll);
    }
    setPendingAction(false);
  }

  if (loading) {
    return <main dir={language === "ar" ? "rtl" : "ltr"} className="min-h-screen bg-[#080d1c] p-6 text-white">
      <div className="mx-auto max-w-6xl"><p role="status" className="mt-12 text-slate-300">{t.loading}</p></div>
    </main>;
  }

  return (
    <main dir={language === "ar" ? "rtl" : "ltr"} className="min-h-screen bg-[#080d1c] px-4 py-8 text-white sm:px-6 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <Link href="/dashboard" className="text-sm font-medium text-violet-300 hover:text-white">← {t.back}</Link>
        <header className="mt-7 flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-violet-400/15 bg-gradient-to-br from-violet-950/70 via-[#17182e] to-[#111a30] p-6 sm:p-8">
          <div><p className="text-xs font-semibold tracking-[0.2em] text-violet-200">PULSE</p><h1 className="mt-3 text-3xl font-bold">{t.title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">{t.subtitle}</p></div>
          {canManage && <button type="button" onClick={() => { setCreateOpen(true); setCreateMessage(""); setNotice(""); }} disabled={!classes.length} title={!classes.length ? t.noClasses : undefined} className="min-h-11 rounded-xl bg-violet-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-50">+ {t.create}</button>}
        </header>
        {notice && <p role="status" className="mt-4 rounded-xl border border-emerald-300/20 bg-emerald-400/5 p-4 text-sm text-emerald-100">{notice}</p>}

        {error ? <section role="alert" className="mt-6 rounded-2xl border border-red-400/25 bg-red-400/5 p-5"><p>{t.error}</p><button type="button" onClick={() => void load()} className="mt-3 rounded-lg border border-white/15 px-4 py-2 text-sm">{t.retry}</button></section> : (
          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(250px,0.8fr)_minmax(0,1.7fr)]">
            <section className="rounded-2xl border border-white/10 bg-[#111a30] p-4 sm:p-5" aria-label={t.title}>
              <div className="flex items-center justify-between gap-3"><h2 className="font-semibold">{t.title}</h2><button type="button" onClick={() => void load()} className="rounded-lg px-3 py-2 text-xs text-violet-200 hover:bg-white/5">{t.refresh}</button></div>
              {!polls.length ? <p className="mt-5 rounded-xl border border-dashed border-white/10 p-5 text-sm leading-6 text-slate-400">{t.empty}</p> : (
                <ul className="mt-4 space-y-2">{polls.map((poll) => <li key={poll.id}><button type="button" onClick={() => setSelectedId(poll.id)} className={`w-full rounded-xl border p-4 text-start transition ${poll.id === selectedId ? "border-violet-300/40 bg-violet-500/10" : "border-white/5 bg-[#080d1c]/60 hover:border-white/15"}`}>
                  <span className="flex items-start justify-between gap-3"><span className="font-medium leading-5">{poll.title}</span><span className="shrink-0 rounded-full bg-white/5 px-2 py-1 text-[11px] text-slate-300">{statusLabel(poll.status, t)}</span></span>
                  <span className="mt-2 block text-xs text-slate-400">{classNames[poll.class_id] ?? t.classLabel}</span>
                </button></li>)}</ul>
              )}
            </section>

            <section className="min-w-0 rounded-2xl border border-white/10 bg-[#111a30] p-5 sm:p-7" aria-live="polite">
              {!selectedPoll ? <p className="rounded-xl border border-dashed border-white/10 p-6 text-sm text-slate-400">{t.selectPoll}</p> : <>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0"><p className="text-xs font-medium uppercase tracking-wider text-violet-300">{classNames[selectedPoll.class_id] ?? t.classLabel}</p><h2 className="mt-2 break-words text-2xl font-bold">{selectedPoll.title}</h2><p className="mt-3 text-lg leading-7 text-slate-100">{selectedPoll.question}</p>{selectedPoll.description && <p className="mt-2 text-sm leading-6 text-slate-400">{selectedPoll.description}</p>}</div>
                  <span className="rounded-full border border-violet-300/20 bg-violet-400/10 px-3 py-1.5 text-xs font-medium text-violet-100">{statusLabel(selectedPoll.status, t)}</span>
                </div>
                {canManage && <div className="mt-5 flex flex-wrap gap-2">{selectedPoll.status === "draft" && <button type="button" disabled={pendingAction} onClick={() => void changeStatus("open")} className="min-h-10 rounded-lg bg-emerald-500/15 px-4 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50">{t.start}</button>}{selectedPoll.status === "open" && <button type="button" disabled={pendingAction} onClick={() => void changeStatus("closed")} className="min-h-10 rounded-lg bg-amber-500/15 px-4 text-sm font-semibold text-amber-100 hover:bg-amber-500/25 disabled:opacity-50">{t.close}</button>}</div>}
                {detailError ? <div role="alert" className="mt-6 rounded-xl border border-red-400/20 bg-red-400/5 p-4"><p className="text-sm text-red-100">{t.error}</p><button type="button" onClick={() => void loadDetails(selectedPoll)} className="mt-3 rounded-lg border border-white/15 px-3 py-2 text-xs">{t.retry}</button></div> : (
                  <div className="mt-7 border-t border-white/10 pt-6">
                    <h3 className="font-semibold">{resultsAreVisible ? t.results : t.question}</h3>
                    {role === "student" && selectedPoll.status === "open" && !hasVoted && <form onSubmit={submitVote} className="mt-4 space-y-3">
                      {options.map((option) => <label key={option.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-[#080d1c]/70 p-4 hover:border-violet-300/30"><input type="radio" name="poll-choice" value={option.id} checked={choice === option.id} onChange={(event) => setChoice(event.target.value)} className="accent-violet-500" /><span className="text-sm leading-6">{option.label}</span></label>)}
                      {!options.length && <p className="text-sm text-slate-400">{t.noOptions}</p>}
                      <button type="submit" disabled={!choice || pendingAction || !options.length} className="min-h-11 rounded-xl bg-violet-500 px-5 py-3 text-sm font-semibold hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-50">{t.vote}</button>
                    </form>}
                    {role === "student" && hasVoted && <p className="mt-4 rounded-xl border border-emerald-300/20 bg-emerald-400/5 p-4 text-sm text-emerald-100">{t.alreadyVoted}</p>}
                    {role === "student" && selectedPoll.status === "draft" && <p className="mt-4 text-sm text-slate-400">{t.draft}</p>}
                    {role === "student" && selectedPoll.status === "closed" && hasVoted && <p className="mt-4 text-sm text-emerald-200">{t.voted}</p>}
                    {!resultsAreVisible && role === "student" && selectedPoll.status === "open" && <p className="mt-4 text-sm text-slate-400">{t.resultsHidden}</p>}
                    {resultsAreVisible && <div className="mt-4 space-y-3">{results.map((result) => {
                      const total = results.reduce((sum, item) => sum + Number(item.vote_count), 0);
                      const percent = total ? Math.round(Number(result.vote_count) * 100 / total) : 0;
                      return <div key={result.option_id} className="rounded-xl border border-white/5 bg-[#080d1c]/70 p-4"><div className="flex items-center justify-between gap-4 text-sm"><span className="break-words">{result.option_label}</span><span className="shrink-0 text-slate-300">{result.vote_count} {t.votes} · {percent}%</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-violet-400 transition-[width]" style={{ width: `${percent}%` }} /></div></div>;
                    })}<p className="text-xs text-slate-500">{results.reduce((sum, item) => sum + Number(item.vote_count), 0)} {t.count}</p></div>}
                  </div>
                )}
                {voteMessage && <p role="status" className="mt-4 text-sm text-violet-200">{voteMessage}</p>}
              </>}
            </section>
          </div>
        )}
        {canManage && !classes.length && !error && <p className="mt-4 text-sm text-slate-400">{t.classesError} <Link href="/classes" className="text-violet-200 underline">{t.noClasses}</Link></p>}
      </div>

      {createOpen && <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 py-8" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !creating) setCreateOpen(false); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="create-poll-title" className="my-auto w-full max-w-2xl rounded-2xl border border-white/10 bg-[#111a30] p-5 shadow-2xl sm:p-7">
          <div className="flex items-start justify-between gap-3"><div><h2 id="create-poll-title" className="text-xl font-bold">{t.createTitle}</h2><p className="mt-1 text-sm text-slate-400">{t.draft}</p></div><button type="button" onClick={() => setCreateOpen(false)} disabled={creating} aria-label={t.closeCreate} className="rounded-lg px-3 py-2 text-slate-300 hover:bg-white/5">×</button></div>
          <form onSubmit={createPoll} className="mt-6 space-y-4">
            <label className="block text-sm font-medium">{t.chooseClass}<select required value={classId} onChange={(event) => setClassId(event.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-3 text-white">{classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label className="block text-sm font-medium">{t.titleLabel}<input required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-3 text-white" /></label>
            <label className="block text-sm font-medium">{t.question}<textarea required maxLength={2000} rows={3} value={question} onChange={(event) => setQuestion(event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-[#080d1c] p-3 text-white" /></label>
            <label className="block text-sm font-medium">{t.description}<textarea maxLength={5000} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-[#080d1c] p-3 text-white" /></label>
            <fieldset><legend className="mb-2 text-sm font-medium">{t.options}</legend><div className="space-y-2">{optionLabels.map((label, index) => <div key={index} className="flex gap-2"><input required={index < 2} maxLength={500} value={label} onChange={(event) => setOptionLabels((items) => items.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} placeholder={`${t.optionPlaceholder} ${index + 1}`} className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#080d1c] px-3 text-white" />{optionLabels.length > 2 && <button type="button" onClick={() => setOptionLabels((items) => items.filter((_, itemIndex) => itemIndex !== index))} aria-label={t.cancel} className="rounded-lg px-3 text-slate-400 hover:bg-white/5">×</button>}</div>)}</div><button type="button" disabled={optionLabels.length >= 12} onClick={() => setOptionLabels((items) => [...items, ""])} className="mt-2 rounded-lg px-3 py-2 text-sm text-violet-200 hover:bg-white/5 disabled:opacity-40">+ {t.addOption}</button></fieldset>
            <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={hideResults} onChange={(event) => setHideResults(event.target.checked)} className="accent-violet-500" />{t.hide}</label>
            {createMessage && <p role="status" className="text-sm text-amber-200">{createMessage}</p>}
            <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 pt-4"><button type="button" disabled={creating} onClick={() => setCreateOpen(false)} className="min-h-10 rounded-xl border border-white/10 px-4 text-sm text-slate-300 hover:bg-white/5">{t.cancel}</button><button type="submit" disabled={creating || !classes.length} className="min-h-10 rounded-xl bg-violet-500 px-4 text-sm font-semibold hover:bg-violet-400 disabled:opacity-50">{creating ? t.loading : t.save}</button></div>
          </form>
        </section>
      </div>}
    </main>
  );
}
