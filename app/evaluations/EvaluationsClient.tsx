"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";

type Role = "student" | "teacher" | "admin";
type Classroom = { id: string; name: string };
type Evaluation = {
  id: string;
  class_id: string;
  title: string;
  description: string | null;
  status: "draft" | "open" | "closed";
  allow_peer_assessment: boolean;
  created_at: string;
};
type Criterion = { id: string; evaluation_id: string; label: string; max_score: number; weight: number; position: number };
type Person = { student_id: string; first_name: string; last_name: string };
type Assessment = { criterion_id: string; assessed_student_id: string; evaluator_id: string; score: number; comment: string | null };
type Grade = { id: string; student_id: string; evaluation_id: string | null; title: string; score: number; max_score: number; created_at: string; released_at: string | null };

const text: Record<Language, Record<string, string>> = {
  fr: {
    title: "Évaluations et notes", subtitle: "Définissez des critères, recueillez les évaluations et partagez les notes.", back: "Tableau de bord", loading: "Chargement des évaluations…", retry: "Réessayer", error: "Les évaluations ne sont pas disponibles. Vérifiez que la migration est déployée.", empty: "Aucune évaluation disponible.", create: "Créer une évaluation", new: "Nouvelle évaluation", class: "Classe", chooseClass: "Choisir une classe", titleField: "Titre", description: "Description (facultative)", criteria: "Critères d’évaluation", criterion: "Critère", maxScore: "Note maximale", weight: "Coefficient", addCriterion: "Ajouter un critère", peer: "Autoriser l’évaluation entre élèves", save: "Créer le brouillon", cancel: "Annuler", draft: "Brouillon", open: "En cours", closed: "Terminée", start: "Ouvrir l’évaluation", close: "Clore l’évaluation", participants: "Élèves", noPeers: "Aucun camarade disponible pour cette évaluation.", peerIntro: "Évaluez vos camarades selon les critères ci-dessous.", submit: "Enregistrer l’évaluation", submitted: "Évaluation enregistrée.", already: "Déjà évalué", peerError: "Impossible d’enregistrer cette évaluation.", createError: "Impossible de créer l’évaluation.", criteriaError: "Ajoutez au moins un critère valide.", statusError: "Impossible de modifier le statut.", grades: "Notes officielles", addGrade: "Ajouter une note", student: "Élève", gradeTitle: "Intitulé", score: "Note obtenue", notes: "Note personnelle (facultative)", publish: "Publier immédiatement", saveGrade: "Enregistrer la note", release: "Publier", released: "Publiée", hidden: "Non publiée", gradeError: "Impossible d’enregistrer cette note.", noGrades: "Aucune note pour le moment.", gradeSummary: "Moyenne", of: "sur", classEmpty: "Créez d’abord une classe.", selectEvaluation: "Choisissez une évaluation.", noCriteria: "Aucun critère n’est disponible.", response: "Commentaire (facultatif)", results: "Évaluations reçues", showDetails: "Résultats privés à l’enseignant.", saveSuccess: "Évaluation créée.", date: "Créée le",
  },
  en: {
    title: "Evaluations and grades", subtitle: "Set criteria, collect assessments, and share grades.", back: "Dashboard", loading: "Loading evaluations…", retry: "Try again", error: "Evaluations are unavailable. Check that the migration has been deployed.", empty: "There are no evaluations yet.", create: "Create evaluation", new: "New evaluation", class: "Class", chooseClass: "Choose a class", titleField: "Title", description: "Description (optional)", criteria: "Evaluation criteria", criterion: "Criterion", maxScore: "Maximum score", weight: "Weight", addCriterion: "Add criterion", peer: "Allow student peer assessment", save: "Create draft", cancel: "Cancel", draft: "Draft", open: "Open", closed: "Closed", start: "Open evaluation", close: "Close evaluation", participants: "Students", noPeers: "There are no classmates available for this evaluation.", peerIntro: "Evaluate classmates using the criteria below.", submit: "Save assessment", submitted: "Assessment saved.", already: "Completed", peerError: "This assessment could not be saved.", createError: "The evaluation could not be created.", criteriaError: "Add at least one valid criterion.", statusError: "The evaluation status could not be changed.", grades: "Official grades", addGrade: "Add a grade", student: "Student", gradeTitle: "Assessment name", score: "Score", notes: "Private teacher note (optional)", publish: "Publish immediately", saveGrade: "Save grade", release: "Publish", released: "Published", hidden: "Not published", gradeError: "The grade could not be saved.", noGrades: "No grades yet.", gradeSummary: "Average", of: "out of", classEmpty: "Create a class first.", selectEvaluation: "Choose an evaluation.", noCriteria: "No criteria are available.", response: "Comment (optional)", results: "Peer assessments", showDetails: "Assessment details are visible to the teacher.", saveSuccess: "Evaluation created.", date: "Created",
  },
  ar: {
    title: "التقييمات والدرجات", subtitle: "حدّد المعايير واجمع التقييمات وشارك الدرجات.", back: "لوحة التحكم", loading: "جارٍ تحميل التقييمات…", retry: "إعادة المحاولة", error: "التقييمات غير متاحة. تحقق من نشر الترحيل.", empty: "لا توجد تقييمات متاحة.", create: "إنشاء تقييم", new: "تقييم جديد", class: "القسم", chooseClass: "اختر قسمًا", titleField: "العنوان", description: "الوصف (اختياري)", criteria: "معايير التقييم", criterion: "المعيار", maxScore: "الدرجة القصوى", weight: "المعامل", addCriterion: "إضافة معيار", peer: "السماح بتقييم التلاميذ لبعضهم", save: "إنشاء مسودة", cancel: "إلغاء", draft: "مسودة", open: "مفتوح", closed: "منتهٍ", start: "فتح التقييم", close: "إنهاء التقييم", participants: "التلاميذ", noPeers: "لا يوجد زملاء متاحون لهذا التقييم.", peerIntro: "قيّم زملاءك وفق المعايير أدناه.", submit: "حفظ التقييم", submitted: "تم حفظ التقييم.", already: "تم", peerError: "تعذّر حفظ هذا التقييم.", createError: "تعذّر إنشاء التقييم.", criteriaError: "أضف معيارًا صالحًا واحدًا على الأقل.", statusError: "تعذّر تغيير حالة التقييم.", grades: "الدرجات الرسمية", addGrade: "إضافة درجة", student: "التلميذ", gradeTitle: "عنوان التقييم", score: "الدرجة", notes: "ملاحظة الأستاذ (اختيارية)", publish: "النشر فورًا", saveGrade: "حفظ الدرجة", release: "نشر", released: "منشورة", hidden: "غير منشورة", gradeError: "تعذّر حفظ الدرجة.", noGrades: "لا توجد درجات بعد.", gradeSummary: "المعدل", of: "من", classEmpty: "أنشئ قسمًا أولًا.", selectEvaluation: "اختر تقييمًا.", noCriteria: "لا توجد معايير متاحة.", response: "تعليق (اختياري)", results: "تقييمات الأقران", showDetails: "تفاصيل التقييم متاحة للأستاذ فقط.", saveSuccess: "تم إنشاء التقييم.", date: "أُنشئ في",
  },
};

function statusName(status: Evaluation["status"], t: Record<string, string>) {
  return status === "draft" ? t.draft : status === "open" ? t.open : t.closed;
}

export default function EvaluationsClient() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = text[language];
  const [role, setRole] = useState<Role | null>(null);
  const [userId, setUserId] = useState("");
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [classNames, setClassNames] = useState<Record<string, string>>({});
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [criteria, setCriteria] = useState<Criterion[]>([]);
  const [peers, setPeers] = useState<Person[]>([]);
  const [targets, setTargets] = useState<Person[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [privateGradeNotes, setPrivateGradeNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [detailError, setDetailError] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [gradeOpen, setGradeOpen] = useState(false);
  const [classId, setClassId] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [description, setDescription] = useState("");
  const [allowPeer, setAllowPeer] = useState(false);
  const [rubric, setRubric] = useState([{ label: "", max: "10", weight: "1" }]);
  const [gradeStudent, setGradeStudent] = useState("");
  const [gradeTitle, setGradeTitle] = useState("");
  const [gradeScore, setGradeScore] = useState("");
  const [gradeMax, setGradeMax] = useState("20");
  const [gradeNotes, setGradeNotes] = useState("");
  const [publishNow, setPublishNow] = useState(false);
  const [responses, setResponses] = useState<Record<string, { score: string; comment: string }>>({});

  const selected = useMemo(() => evaluations.find((item) => item.id === selectedId) ?? null, [evaluations, selectedId]);
  const teacher = role === "teacher" || role === "admin";

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) { router.replace("/login"); return; }
      setUserId(user.id);
      const { data: profile, error: profileError } = await supabase.from("profiles")
        .select("role").eq("id", user.id).single();
      if (profileError || !profile || !["student", "teacher", "admin"].includes(profile.role)) throw profileError;
      const currentRole = profile.role as Role;
      setRole(currentRole);
      const { data: evaluationRows, error: evaluationError } = await supabase.from("class_evaluations")
        .select("id,class_id,title,description,status,allow_peer_assessment,created_at")
        .order("created_at", { ascending: false });
      if (evaluationError) throw evaluationError;
      const nextEvaluations = (evaluationRows ?? []) as Evaluation[];
      setEvaluations(nextEvaluations);
      setSelectedId((existing) => existing && nextEvaluations.some((row) => row.id === existing) ? existing : nextEvaluations[0]?.id ?? "");

      let classRows: Classroom[] = [];
      if (currentRole === "student") {
        const { data: memberships, error: membershipError } = await supabase.from("class_members")
          .select("class_id").eq("student_id", user.id);
        if (membershipError) throw membershipError;
        const ids = [...new Set((memberships ?? []).map((membership) => membership.class_id as string))];
        if (ids.length) {
          const { data, error: classError } = await supabase.from("classes")
            .select("id,name").in("id", ids).order("name");
          if (classError) throw classError;
          classRows = (data ?? []) as Classroom[];
        }
      } else {
        const { data, error: classError } = await supabase.from("classes").select("id,name").order("name");
        if (classError) throw classError;
        classRows = (data ?? []) as Classroom[];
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

  const loadDetails = useCallback(async (evaluation: Evaluation) => {
    setDetailError(false);
    setNotice("");
    try {
      const { data: criterionRows, error: criterionError } = await supabase.from("evaluation_criteria")
        .select("id,evaluation_id,label,max_score,weight,position")
        .eq("evaluation_id", evaluation.id).order("position");
      if (criterionError) throw criterionError;
      setCriteria((criterionRows ?? []) as Criterion[]);

      if (role === "student" && evaluation.status === "open" && evaluation.allow_peer_assessment) {
        const [{ data: peerRows, error: peerError }, { data: ownRows, error: ownError }] = await Promise.all([
          supabase.rpc("get_evaluation_peers", { target_evaluation_id: evaluation.id }),
          supabase.from("student_assessments").select("criterion_id,assessed_student_id,evaluator_id,score,comment")
            .eq("evaluation_id", evaluation.id).eq("evaluator_id", userId),
        ]);
        if (peerError || ownError) throw peerError ?? ownError;
        setPeers((peerRows ?? []) as Person[]);
        setAssessments((ownRows ?? []) as Assessment[]);
      } else {
        setPeers([]);
        setAssessments([]);
      }

      if (teacher) {
        const [{ data: gradeTargets, error: targetError }, { data: gradeRows, error: gradeError }, { data: assessmentRows, error: assessmentError }, { data: noteRows, error: noteError }] = await Promise.all([
          supabase.rpc("get_grade_targets", { target_class_id: evaluation.class_id }),
          supabase.from("student_grades").select("id,student_id,evaluation_id,title,score,max_score,created_at,released_at")
            .eq("class_id", evaluation.class_id).eq("evaluation_id", evaluation.id).order("created_at", { ascending: false }),
          supabase.from("student_assessments").select("criterion_id,assessed_student_id,evaluator_id,score,comment")
            .eq("evaluation_id", evaluation.id),
          supabase.from("teacher_grade_notes").select("grade_id,note").eq("class_id", evaluation.class_id),
        ]);
        if (targetError || gradeError || assessmentError || noteError) throw targetError ?? gradeError ?? assessmentError ?? noteError;
        const nextTargets = (gradeTargets ?? []) as Person[];
        setTargets(nextTargets);
        setGrades((gradeRows ?? []) as Grade[]);
        setPrivateGradeNotes(Object.fromEntries((noteRows ?? []).map((row) => [row.grade_id as string, row.note as string])));
        setAssessments((assessmentRows ?? []) as Assessment[]);
        setGradeStudent((current) => nextTargets.some((target) => target.student_id === current)
          ? current
          : nextTargets[0]?.student_id || "");
      } else {
        const { data: ownGrades, error: gradeError } = await supabase.from("student_grades")
          .select("id,student_id,evaluation_id,title,score,max_score,created_at,released_at")
          .eq("student_id", userId).eq("class_id", evaluation.class_id).eq("evaluation_id", evaluation.id).not("released_at", "is", null)
          .order("created_at", { ascending: false });
        if (gradeError) throw gradeError;
        setGrades((ownGrades ?? []) as Grade[]);
        setTargets([]);
        setAssessments([]);
        setPrivateGradeNotes({});
      }
    } catch {
      setDetailError(true);
      setCriteria([]);
      setPeers([]);
      setTargets([]);
      setGrades([]);
      setAssessments([]);
    }
  }, [role, teacher, userId]);

  useEffect(() => {
    if (!selected) return;
    const task = window.setTimeout(() => { void loadDetails(selected); }, 0);
    return () => window.clearTimeout(task);
  }, [selected, loadDetails]);

  async function createEvaluation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    const clean = rubric.map((item) => ({ ...item, label: item.label.trim() })).filter((item) => item.label);
    if (!classId || !formTitle.trim() || !clean.length || clean.some((item) => Number(item.max) <= 0 || Number(item.weight) <= 0)) {
      setNotice(t.criteriaError); return;
    }
    setBusy(true);
    try {
      const { data: evaluationId, error: rpcError } = await supabase.rpc("create_class_evaluation", {
        target_class_id: classId,
        target_title: formTitle.trim(),
        target_description: description.trim() || null,
        target_allow_peer_assessment: allowPeer,
        target_criteria_labels: clean.map((item) => item.label),
        target_max_scores: clean.map((item) => Number(item.max)),
        target_weights: clean.map((item) => Number(item.weight)),
      });
      if (rpcError || typeof evaluationId !== "string") throw rpcError ?? new Error("Evaluation creation failed");
      setFormTitle(""); setDescription(""); setAllowPeer(false); setRubric([{ label: "", max: "10", weight: "1" }]);
      setCreateOpen(false);
      await load();
      setSelectedId(evaluationId);
      setNotice(t.saveSuccess);
    } catch {
      setNotice(t.createError);
    } finally { setBusy(false); }
  }

  async function setStatus(next: "open" | "closed") {
    if (!selected) return;
    setBusy(true); setNotice("");
    try {
      const { error: updateError } = await supabase.from("class_evaluations").update({ status: next }).eq("id", selected.id);
      if (updateError) throw updateError;
      await load();
    } catch { setNotice(t.statusError); }
    finally { setBusy(false); }
  }

  async function submitAssessment(event: FormEvent<HTMLFormElement>, peer: Person) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true); setNotice("");
    try {
      for (const criterion of criteria) {
        const response = responses[`${peer.student_id}:${criterion.id}`];
        if (!response || response.score === "" || Number(response.score) < 0 || Number(response.score) > Number(criterion.max_score)) {
          throw new Error("Invalid score");
        }
      }
      const rows = criteria.map((criterion) => {
        const response = responses[`${peer.student_id}:${criterion.id}`];
        return {
          evaluation_id: selected.id,
          criterion_id: criterion.id,
          assessed_student_id: peer.student_id,
          evaluator_id: userId,
          score: Number(response.score),
          comment: response.comment.trim() || null,
        };
      });
      const { error: insertError } = await supabase.from("student_assessments").insert(rows);
      if (insertError) throw insertError;
      setNotice(t.submitted);
      await loadDetails(selected);
    } catch { setNotice(t.peerError); }
    finally { setBusy(false); }
  }

  async function addGrade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !gradeStudent) return;
    setBusy(true); setNotice("");
    const { error: insertError } = await supabase.rpc("create_student_grade", {
      target_class_id: selected.class_id,
      target_student_id: gradeStudent,
      target_evaluation_id: selected.id,
      target_title: gradeTitle.trim() || selected.title,
      target_score: Number(gradeScore),
      target_max_score: Number(gradeMax),
      target_teacher_note: gradeNotes.trim() || null,
      target_release: publishNow,
    });
    if (insertError) setNotice(t.gradeError);
    else {
      setGradeOpen(false); setGradeTitle(""); setGradeScore(""); setGradeMax("20"); setGradeNotes(""); setPublishNow(false);
      setNotice(t.saveSuccess);
      await loadDetails(selected);
    }
    setBusy(false);
  }

  async function releaseGrade(grade: Grade) {
    setBusy(true); setNotice("");
    const { error: updateError } = await supabase.from("student_grades")
      .update({ released_at: new Date().toISOString() }).eq("id", grade.id);
    if (updateError) setNotice(t.gradeError);
    else if (selected) await loadDetails(selected);
    setBusy(false);
  }

  const studentNames = useMemo(() => Object.fromEntries(targets.map((person) => [person.student_id, `${person.first_name} ${person.last_name}`])), [targets]);

  if (loading) return <main dir={language === "ar" ? "rtl" : "ltr"} className="min-h-screen bg-[#080d1c] p-6 text-white"><p role="status" className="mx-auto mt-12 max-w-6xl text-slate-300">{t.loading}</p></main>;

  return (
    <main dir={language === "ar" ? "rtl" : "ltr"} className="min-h-screen bg-[#080d1c] px-4 py-8 text-white sm:px-6 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <Link href="/dashboard" className="text-sm font-medium text-violet-300 hover:text-white">← {t.back}</Link>
        <header className="mt-7 flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-violet-400/15 bg-gradient-to-br from-violet-950/70 via-[#17182e] to-[#111a30] p-6 sm:p-8">
          <div><p className="text-xs font-semibold tracking-[0.2em] text-violet-200">PULSE</p><h1 className="mt-3 text-3xl font-bold">{t.title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">{t.subtitle}</p></div>
          {teacher && <button type="button" disabled={!classes.length} onClick={() => { setCreateOpen(true); setNotice(""); }} className="min-h-11 rounded-xl bg-violet-500 px-5 py-3 text-sm font-semibold hover:bg-violet-400 disabled:opacity-50">+ {t.create}</button>}
        </header>
        {notice && <p role="status" className="mt-4 rounded-xl border border-violet-300/20 bg-violet-400/5 p-4 text-sm text-violet-100">{notice}</p>}
        {error ? <section role="alert" className="mt-6 rounded-2xl border border-red-400/20 bg-red-400/5 p-5"><p>{t.error}</p><button type="button" onClick={() => void load()} className="mt-3 rounded-lg border border-white/15 px-4 py-2 text-sm">{t.retry}</button></section> : (
          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(250px,0.8fr)_minmax(0,1.7fr)]">
            <section className="rounded-2xl border border-white/10 bg-[#111a30] p-4 sm:p-5"><h2 className="font-semibold">{t.title}</h2>
              {!evaluations.length ? <p className="mt-5 rounded-xl border border-dashed border-white/10 p-5 text-sm text-slate-400">{t.empty}</p> : <ul className="mt-4 space-y-2">{evaluations.map((item) => <li key={item.id}><button type="button" onClick={() => setSelectedId(item.id)} className={`w-full rounded-xl border p-4 text-start ${item.id === selectedId ? "border-violet-300/40 bg-violet-500/10" : "border-white/5 bg-[#080d1c]/60 hover:border-white/15"}`}><span className="flex items-start justify-between gap-3"><span className="font-medium">{item.title}</span><span className="shrink-0 rounded-full bg-white/5 px-2 py-1 text-[11px]">{statusName(item.status, t)}</span></span><span className="mt-2 block text-xs text-slate-400">{classNames[item.class_id] ?? t.class}</span></button></li>)}</ul>}
            </section>
            <section className="min-w-0 rounded-2xl border border-white/10 bg-[#111a30] p-5 sm:p-7">
              {!selected ? <p className="text-sm text-slate-400">{t.selectEvaluation}</p> : <>
                <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs uppercase tracking-wider text-violet-300">{classNames[selected.class_id] ?? t.class}</p><h2 className="mt-2 text-2xl font-bold">{selected.title}</h2>{selected.description && <p className="mt-2 text-sm leading-6 text-slate-400">{selected.description}</p>}</div><span className="rounded-full border border-violet-300/20 bg-violet-400/10 px-3 py-1.5 text-xs text-violet-100">{statusName(selected.status, t)}</span></header>
                {teacher && <div className="mt-4 flex flex-wrap gap-2">{selected.status === "draft" && <button type="button" disabled={busy} onClick={() => void setStatus("open")} className="min-h-10 rounded-lg bg-emerald-500/15 px-4 text-sm font-semibold text-emerald-200 disabled:opacity-50">{t.start}</button>}{selected.status === "open" && <button type="button" disabled={busy} onClick={() => void setStatus("closed")} className="min-h-10 rounded-lg bg-amber-500/15 px-4 text-sm font-semibold text-amber-100 disabled:opacity-50">{t.close}</button>}</div>}
                {detailError ? <div role="alert" className="mt-5 rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-sm"><p>{t.error}</p><button type="button" onClick={() => void loadDetails(selected)} className="mt-3 underline">{t.retry}</button></div> : <>
                  <div className="mt-6 border-t border-white/10 pt-5"><h3 className="font-semibold">{t.criteria}</h3>{criteria.length ? <ul className="mt-3 grid gap-2 sm:grid-cols-2">{criteria.map((item) => <li key={item.id} className="rounded-xl border border-white/5 bg-[#080d1c]/60 p-3"><p className="font-medium">{item.label}</p><p className="mt-1 text-xs text-slate-400">{item.max_score} {t.of} · {t.weight}: {item.weight}</p></li>)}</ul> : <p className="mt-3 text-sm text-slate-400">{t.noCriteria}</p>}</div>

                  {role === "student" && selected.status === "open" && selected.allow_peer_assessment && <section className="mt-6 border-t border-white/10 pt-5"><h3 className="font-semibold">{t.participants}</h3><p className="mt-1 text-sm text-slate-400">{t.peerIntro}</p>{!peers.length ? <p className="mt-4 text-sm text-slate-400">{t.noPeers}</p> : <div className="mt-4 space-y-4">{peers.map((peer) => { const done = criteria.length > 0 && criteria.every((criterion) => assessments.some((row) => row.assessed_student_id === peer.student_id && row.criterion_id === criterion.id)); return <form key={peer.student_id} onSubmit={(event) => void submitAssessment(event, peer)} className="rounded-2xl border border-white/10 bg-[#080d1c]/60 p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">{peer.first_name} {peer.last_name}</h4>{done && <span className="text-xs text-emerald-200">{t.already}</span>}</div>{!done && criteria.map((criterion) => { const key = `${peer.student_id}:${criterion.id}`; const response = responses[key] ?? { score: "", comment: "" }; return <div key={criterion.id} className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_120px]"><label className="text-sm text-slate-200">{criterion.label}<span className="ms-2 text-xs text-slate-400">/ {criterion.max_score}</span><input type="number" required min="0" max={criterion.max_score} step="0.01" value={response.score} onChange={(event) => setResponses((state) => ({ ...state, [key]: { ...response, score: event.target.value } }))} className="mt-2 min-h-10 w-full rounded-lg border border-white/10 bg-[#111a30] px-3" /></label><label className="text-sm text-slate-200 sm:col-span-2">{t.response}<input maxLength={3000} value={response.comment} onChange={(event) => setResponses((state) => ({ ...state, [key]: { ...response, comment: event.target.value } }))} className="mt-2 min-h-10 w-full rounded-lg border border-white/10 bg-[#111a30] px-3" /></label></div>; })}{!done && <button disabled={busy || !criteria.length} type="submit" className="mt-4 min-h-10 rounded-lg bg-violet-500 px-4 text-sm font-semibold hover:bg-violet-400 disabled:opacity-50">{t.submit}</button>}</form>; })}</div>}</section>}

                  {teacher && selected.status !== "draft" && <section className="mt-6 border-t border-white/10 pt-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">{t.results}</h3><p className="mt-1 text-xs text-slate-400">{t.showDetails}</p></div>{selected.status === "closed" && <button type="button" onClick={() => setGradeOpen(true)} disabled={!targets.length} className="min-h-10 rounded-lg bg-violet-500/15 px-4 text-sm font-semibold text-violet-100 hover:bg-violet-500/25 disabled:opacity-50">+ {t.addGrade}</button>}</div>{assessments.length ? <ul className="mt-4 space-y-2">{assessments.map((assessment, index) => <li key={`${assessment.evaluator_id}-${assessment.assessed_student_id}-${assessment.criterion_id}-${index}`} className="rounded-xl border border-white/5 bg-[#080d1c]/60 p-3 text-sm"><span className="font-medium">{studentNames[assessment.assessed_student_id] ?? t.student}</span><span className="mx-2 text-slate-500">·</span><span>{criteria.find((criterion) => criterion.id === assessment.criterion_id)?.label}</span><span className="ms-2 text-violet-200">{assessment.score}</span>{assessment.comment && <p className="mt-2 text-slate-400">{assessment.comment}</p>}</li>)}</ul> : <p className="mt-3 text-sm text-slate-400">{t.noGrades}</p>}</section>}

                  <section className="mt-6 border-t border-white/10 pt-5"><h3 className="font-semibold">{t.grades}</h3>{!teacher && grades.length > 0 && <p className="mt-2 text-sm text-slate-300">{t.gradeSummary}: {(grades.reduce((sum, grade) => sum + Number(grade.score), 0) / grades.reduce((sum, grade) => sum + Number(grade.max_score), 0) * 100).toFixed(1)}%</p>}{grades.length ? <ul className="mt-4 space-y-2">{grades.map((grade) => <li key={grade.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/5 bg-[#080d1c]/60 p-4"><div><p className="font-medium">{teacher ? studentNames[grade.student_id] ?? t.student : grade.title}</p><p className="mt-1 text-xs text-slate-400">{grade.score} / {grade.max_score}</p>{teacher && privateGradeNotes[grade.id] && <p className="mt-2 text-xs text-slate-400">{privateGradeNotes[grade.id]}</p>}</div><div className="flex items-center gap-2"><span className="text-xs text-slate-400">{grade.released_at ? t.released : t.hidden}</span>{teacher && !grade.released_at && <button type="button" disabled={busy} onClick={() => void releaseGrade(grade)} className="min-h-9 rounded-lg bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-100 disabled:opacity-50">{t.release}</button>}</div></li>)}</ul> : <p className="mt-3 text-sm text-slate-400">{t.noGrades}</p>}</section>
                </>}
              </>}
            </section>
          </div>
        )}
      </div>

      {createOpen && <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 py-8"><section role="dialog" aria-modal="true" aria-labelledby="evaluation-create-title" className="my-auto w-full max-w-2xl rounded-2xl border border-white/10 bg-[#111a30] p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between gap-4"><h2 id="evaluation-create-title" className="text-xl font-bold">{t.new}</h2><button type="button" onClick={() => setCreateOpen(false)} aria-label={t.cancel} className="rounded-lg px-3 py-2 hover:bg-white/5">×</button></div><form onSubmit={createEvaluation} className="mt-5 space-y-4"><label className="block text-sm">{t.chooseClass}<select value={classId} onChange={(event) => setClassId(event.target.value)} required className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-3">{classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="block text-sm">{t.titleField}<input value={formTitle} maxLength={160} onChange={(event) => setFormTitle(event.target.value)} required className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-3" /></label><label className="block text-sm">{t.description}<textarea value={description} maxLength={5000} onChange={(event) => setDescription(event.target.value)} rows={2} className="mt-2 w-full rounded-xl border border-white/10 bg-[#080d1c] p-3" /></label><fieldset><legend className="mb-2 text-sm">{t.criteria}</legend><div className="space-y-3">{rubric.map((row, index) => <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_110px_100px_auto]"><input required value={row.label} maxLength={300} aria-label={`${t.criterion} ${index + 1}`} placeholder={t.criterion} onChange={(event) => setRubric((items) => items.map((item, i) => i === index ? { ...item, label: event.target.value } : item))} className="min-h-10 min-w-0 rounded-lg border border-white/10 bg-[#080d1c] px-3" /><input required type="number" min="0.01" max="10000" step="0.01" value={row.max} aria-label={t.maxScore} onChange={(event) => setRubric((items) => items.map((item, i) => i === index ? { ...item, max: event.target.value } : item))} className="min-h-10 rounded-lg border border-white/10 bg-[#080d1c] px-3" /><input required type="number" min="0.01" max="10000" step="0.01" value={row.weight} aria-label={t.weight} onChange={(event) => setRubric((items) => items.map((item, i) => i === index ? { ...item, weight: event.target.value } : item))} className="min-h-10 rounded-lg border border-white/10 bg-[#080d1c] px-3" />{rubric.length > 1 && <button type="button" aria-label={t.cancel} onClick={() => setRubric((items) => items.filter((_, i) => i !== index))} className="rounded-lg px-3 text-slate-400 hover:bg-white/5">×</button>}</div>)}</div><button type="button" disabled={rubric.length >= 20} onClick={() => setRubric((items) => [...items, { label: "", max: "10", weight: "1" }])} className="mt-2 rounded-lg px-3 py-2 text-sm text-violet-200 disabled:opacity-40">+ {t.addCriterion}</button></fieldset><label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={allowPeer} onChange={(event) => setAllowPeer(event.target.checked)} className="accent-violet-500" />{t.peer}</label>{notice && <p role="alert" className="text-sm text-amber-200">{notice}</p>}<div className="flex justify-end gap-2 border-t border-white/10 pt-4"><button type="button" onClick={() => setCreateOpen(false)} className="min-h-10 rounded-xl border border-white/10 px-4 text-sm">{t.cancel}</button><button type="submit" disabled={busy || !classes.length} className="min-h-10 rounded-xl bg-violet-500 px-4 text-sm font-semibold disabled:opacity-50">{busy ? t.loading : t.save}</button></div></form></section></div>}

      {gradeOpen && selected && <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 py-8"><section role="dialog" aria-modal="true" aria-labelledby="grade-create-title" className="my-auto w-full max-w-lg rounded-2xl border border-white/10 bg-[#111a30] p-5 shadow-2xl sm:p-7"><h2 id="grade-create-title" className="text-xl font-bold">{t.addGrade}</h2><form onSubmit={addGrade} className="mt-5 space-y-4"><label className="block text-sm">{t.student}<select value={gradeStudent} onChange={(event) => setGradeStudent(event.target.value)} required className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-3">{targets.map((item) => <option key={item.student_id} value={item.student_id}>{item.first_name} {item.last_name}</option>)}</select></label><label className="block text-sm">{t.gradeTitle}<input value={gradeTitle} maxLength={200} onChange={(event) => setGradeTitle(event.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-3" placeholder={selected.title} /></label><div className="grid grid-cols-2 gap-3"><label className="block text-sm">{t.score}<input type="number" required min="0" max={gradeMax || 10000} step="0.01" value={gradeScore} onChange={(event) => setGradeScore(event.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-3" /></label><label className="block text-sm">{t.maxScore}<input type="number" required min="0.01" max="10000" step="0.01" value={gradeMax} onChange={(event) => setGradeMax(event.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-3" /></label></div><label className="block text-sm">{t.notes}<textarea maxLength={5000} rows={3} value={gradeNotes} onChange={(event) => setGradeNotes(event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-[#080d1c] p-3" /></label><label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={publishNow} onChange={(event) => setPublishNow(event.target.checked)} className="accent-violet-500" />{t.publish}</label><div className="flex justify-end gap-2 border-t border-white/10 pt-4"><button type="button" onClick={() => setGradeOpen(false)} className="min-h-10 rounded-xl border border-white/10 px-4 text-sm">{t.cancel}</button><button type="submit" disabled={busy || !targets.length} className="min-h-10 rounded-xl bg-violet-500 px-4 text-sm font-semibold disabled:opacity-50">{t.saveGrade}</button></div></form></section></div>}
    </main>
  );
}
