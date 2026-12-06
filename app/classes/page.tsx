"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useLanguage } from "@/lib/i18n";

type ClassItem = { id: string; name: string; class_code?: string | null; created_at: string };
type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string; retryable: boolean }
  | { status: "empty" }
  | { status: "ready"; classes: ClassItem[] };
type Copy = {
  title: string; subtitle: string; createTitle: string; nameLabel: string;
  namePlaceholder: string; create: string; creating: string; list: string;
  loading: string; empty: string; open: string; code: string; back: string;
  authError: string; roleError: string; loadError: string; createError: string;
  codeLoadError?: string; codeUnavailable?: string; created: string; retry: string;
  edit: string; save: string; cancel: string;
  updated: string; updateError: string;
};

const copy: Record<"fr" | "en" | "ar", Copy> = {
  fr: {
    title: "Vos classes", subtitle: "Retrouvez les classes que vous enseignez ou que vous avez rejointes.",
    createTitle: "Créer une classe", nameLabel: "Nom de la classe", namePlaceholder: "Ex. : 2BAC PC",
    create: "Créer la classe", creating: "Création…", list: "Classes disponibles", loading: "Chargement des classes…",
    empty: "Aucune classe disponible pour le moment.", open: "Ouvrir la classe", code: "Code à partager",
    back: "Retour au tableau de bord", authError: "Votre session n’a pas pu être vérifiée.",
    roleError: "La gestion des classes est réservée aux enseignants et aux administrateurs.",
    loadError: "Impossible de charger les classes. Vérifiez l’accès à vos classes puis réessayez.",
    createError: "La classe n’a pas pu être créée. Vérifiez les champs et vos autorisations.",
    created: "Classe créée.", retry: "Réessayer", edit: "Renommer", save: "Enregistrer",
    cancel: "Annuler", updated: "Classe mise à jour.", updateError: "Impossible de modifier cette classe. Vérifiez vos autorisations.",
  },
  en: {
    title: "Your classes", subtitle: "Find the classes you teach or have joined.",
    createTitle: "Create a class", nameLabel: "Class name", namePlaceholder: "For example: Year 2 Science",
    create: "Create class", creating: "Creating…", list: "Available classes", loading: "Loading classes…",
    empty: "No classes are available yet.", open: "Open class", code: "Share code",
    back: "Back to dashboard", authError: "Your session could not be verified.",
    roleError: "Class management is for teachers and administrators.",
    loadError: "Could not load classes. Check your access and try again.",
    createError: "The class could not be created. Check the details and your permissions.",
    codeLoadError: "Class codes could not be loaded. Your class list is still available.",
    codeUnavailable: "No code is available for this class.",
    created: "Class created.", retry: "Try again", edit: "Rename", save: "Save",
    cancel: "Cancel", updated: "Class updated.", updateError: "Could not update this class. Check your permissions.",
  },
  ar: {
    title: "أقسامي", subtitle: "اعثر على الأقسام التي تدرسها أو انضممت إليها.",
    createTitle: "إنشاء قسم", nameLabel: "اسم القسم", namePlaceholder: "مثال: السنة الثانية علوم",
    create: "إنشاء القسم", creating: "جارٍ الإنشاء…", list: "الأقسام المتاحة", loading: "جارٍ تحميل الأقسام…",
    empty: "لا توجد أقسام متاحة حالياً.", open: "فتح القسم", code: "رمز المشاركة",
    back: "العودة إلى لوحة التحكم", authError: "تعذّر التحقق من جلستك.",
    roleError: "إدارة الأقسام متاحة للأساتذة والمديرين.",
    loadError: "تعذّر تحميل الأقسام. تحقّق من صلاحية الوصول ثم أعد المحاولة.",
    createError: "تعذّر إنشاء القسم. تحقّق من البيانات والصلاحيات.",
    created: "تم إنشاء القسم.", retry: "إعادة المحاولة", edit: "إعادة التسمية", save: "حفظ",
    cancel: "إلغاء", updated: "تم تحديث القسم.", updateError: "تعذر تحديث القسم. تحقق من الصلاحيات.",
  },
};

export default function ClassesPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = copy[language];
  const [name, setName] = useState("");
  const [loadState, setLoadState] = useState<LoadState>({ status: "loading" });
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState("");
  const [isTeacher, setIsTeacher] = useState(false);
  const [canManage, setCanManage] = useState(false);
  const [codeLoadError, setCodeLoadError] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [classNameDraft, setClassNameDraft] = useState("");
  const [busyClassId, setBusyClassId] = useState<string | null>(null);

  const loadClasses = useCallback(async () => {
    setLoadState({ status: "loading" });
    setNotice("");
    setCodeLoadError(false);
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) {
        setLoadState({ status: "error", message: t.authError, retryable: true });
        return;
      }
      if (!user) {
        router.replace("/login");
        return;
      }
      setUserId(user.id);

      const { data: profile, error: profileError } = await supabase
        .from("profiles").select("role").eq("id", user.id).single();
      if (profileError || !profile) {
        setLoadState({ status: "error", message: t.loadError, retryable: true });
        return;
      }
      const permitted = profile.role === "teacher" || profile.role === "admin";
      const isTeacherRole = profile.role === "teacher";
      setCanManage(isTeacherRole);
      setIsTeacher(isTeacherRole);
      if (profile.role === "student") {
        const { data: memberships, error: membershipError } = await supabase
          .from("class_members").select("class_id").eq("student_id", user.id);
        if (membershipError) {
          setLoadState({ status: "error", message: t.loadError, retryable: true });
          return;
        }
        const ids = (memberships ?? []).map((membership) => membership.class_id);
        if (ids.length === 0) {
          setLoadState({ status: "empty" });
          return;
        }
        const { data, error } = await supabase.from("classes").select("id, name, created_at")
          .in("id", ids).order("name", { ascending: true });
        if (error) {
          setLoadState({ status: "error", message: t.loadError, retryable: true });
          return;
        }
        setLoadState(data?.length
          ? { status: "ready", classes: data }
          : { status: "empty" });
        return;
      }
      if (!permitted) {
        setLoadState({ status: "error", message: t.roleError, retryable: false });
        return;
      }

      let classQuery = supabase.from("classes").select("id, name, created_at")
        .order("created_at", { ascending: false });
      if (profile.role === "teacher") classQuery = classQuery.eq("teacher_id", user.id);
      const { data, error } = await classQuery;
      if (error) {
        setLoadState({ status: "error", message: t.loadError, retryable: true });
        return;
      }

      const codeByClassId = new Map<string, string>();
      try {
        const { data: codeRows, error: codeError } = await supabase.rpc("get_owned_class_codes");
        if (codeError) throw codeError;
        for (const row of codeRows ?? []) {
          codeByClassId.set(row.class_id, row.class_code);
        }
      } catch {
        setCodeLoadError(true);
      }

      const classesWithCodes = (data ?? []).map((classItem) => ({
        ...classItem,
        class_code: codeByClassId.get(classItem.id) ?? null,
      }));
      setLoadState(classesWithCodes.length
        ? { status: "ready", classes: classesWithCodes }
        : { status: "empty" });
    } catch {
      setLoadState({ status: "error", message: t.loadError, retryable: true });
    }
  }, [router, t.authError, t.loadError, t.roleError]);

  async function renameClass(classItem: ClassItem) {
    const cleanName = classNameDraft.trim();
    if (!userId || !cleanName || busyClassId) return;
    setBusyClassId(classItem.id);
    setNotice("");
    try {
      const { data, error } = await supabase.from("classes")
        .update({ name: cleanName }).eq("id", classItem.id).eq("teacher_id", userId)
        .select("id").maybeSingle();
      if (error || !data) { setNotice(t.updateError); return; }
      setEditingClassId(null);
      await loadClasses();
      setNotice(t.updated);
    } catch {
      setNotice(t.updateError);
    } finally {
      setBusyClassId(null);
    }
  }

  useEffect(() => {
    const task = window.setTimeout(() => { void loadClasses(); }, 0);
    return () => window.clearTimeout(task);
  }, [loadClasses]);

  async function createClass(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || !isTeacher || creating) return;
    const cleanName = name.trim();
    if (!cleanName) return;
    setCreating(true);
    setNotice("");
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) { setNotice(t.authError); return; }
      if (!user) { router.replace("/login"); return; }
      const classCode = crypto.randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase();
      const { error } = await supabase.from("classes").insert({
        name: cleanName, class_code: classCode, teacher_id: user.id,
      });
      if (error) { setNotice(t.createError); return; }
      setName("");
      await loadClasses();
      setNotice(t.created);
    } catch {
      setNotice(t.createError);
    } finally {
      setCreating(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#080d1c] px-4 py-8 text-white sm:px-6 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <Link href="/dashboard" className="text-sm font-medium text-violet-300 hover:text-white">← {t.back}</Link>
        <header className="mb-8 mt-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">PULSE · CLASSROOM</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{t.title}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">{t.subtitle}</p>
        </header>

        {isTeacher && (
          <form onSubmit={createClass} className="mb-10 rounded-2xl border border-white/10 bg-[#111a30] p-5 sm:p-7">
            <h2 className="text-lg font-semibold">{t.createTitle}</h2>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <label className="sr-only" htmlFor="class-name">{t.nameLabel}</label>
              <input id="class-name" value={name} onChange={(event) => setName(event.target.value)}
                placeholder={t.namePlaceholder} maxLength={100} required disabled={creating}
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#080d1c] px-4 py-3 outline-none transition placeholder:text-slate-500 focus:border-violet-400 focus:ring-2 focus:ring-violet-500/20 disabled:opacity-60" />
              <button type="submit" disabled={creating || !name.trim()}
                className="rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50">
                {creating ? t.creating : t.create}
              </button>
            </div>
          </form>
        )}

        {notice && <div role="status" aria-live="polite" className="mb-6 rounded-xl border border-white/10 bg-[#111a30] p-4 text-sm text-slate-200">{notice}</div>}

        <section aria-labelledby="class-list-title">
          <h2 id="class-list-title" className="mb-4 text-xl font-semibold">{t.list}</h2>
          {isTeacher && codeLoadError && (
            <div role="alert" className="mb-4 rounded-xl border border-amber-300/20 bg-amber-300/5 p-4 text-sm text-amber-100">
              <p>{t.codeLoadError ?? t.loadError}</p>
              <button type="button" onClick={() => void loadClasses()} className="mt-3 min-h-10 rounded-lg border border-amber-200/20 px-3 font-semibold hover:bg-amber-200/10">{t.retry}</button>
            </div>
          )}
          {loadState.status === "loading" ? (
            <div role="status" aria-live="polite" className="rounded-2xl border border-white/10 bg-[#111a30] p-8 text-center text-sm text-slate-300">
              <span className="mx-auto mb-3 block h-6 w-6 animate-spin rounded-full border-2 border-violet-300/30 border-t-violet-300" aria-hidden="true" />
              {t.loading}
            </div>
          ) : loadState.status === "error" ? (
            <div role="alert" className="rounded-2xl border border-red-400/20 bg-red-400/5 p-6">
              <p className="text-sm leading-6 text-red-100">{loadState.message}</p>
              {loadState.retryable && <button type="button" onClick={() => void loadClasses()} className="mt-4 min-h-11 rounded-xl border border-red-300/25 px-4 text-sm font-semibold text-red-100 transition hover:bg-red-400/10">{t.retry}</button>}
            </div>
          ) : loadState.status === "empty" ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.03] p-8 text-center text-slate-400">{t.empty}</div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {loadState.classes.map((item) => (
                <li key={item.id} className="rounded-2xl border border-white/10 bg-[#111a30] p-5 transition hover:border-violet-400/50">
                  {editingClassId === item.id ? (
                    <form onSubmit={(event) => { event.preventDefault(); void renameClass(item); }} className="space-y-3">
                      <label htmlFor={`class-name-${item.id}`} className="sr-only">{t.nameLabel}</label>
                      <input id={`class-name-${item.id}`} value={classNameDraft} onChange={(event) => setClassNameDraft(event.target.value)} maxLength={100} required disabled={busyClassId === item.id} className="min-h-11 w-full rounded-lg border border-white/10 bg-[#080d1c] px-3 text-sm outline-none focus:border-violet-400" />
                      <div className="flex gap-2">
                        <button type="submit" disabled={busyClassId === item.id || !classNameDraft.trim()} className="min-h-10 flex-1 rounded-lg bg-violet-600 px-3 text-sm font-semibold disabled:opacity-50">{busyClassId === item.id ? t.creating : t.save}</button>
                        <button type="button" disabled={busyClassId === item.id} onClick={() => setEditingClassId(null)} className="min-h-10 rounded-lg border border-white/10 px-3 text-sm">{t.cancel}</button>
                      </div>
                    </form>
                  ) : <h3 className="break-words text-lg font-semibold">{item.name}</h3>}
                  {isTeacher && item.class_code && <p className="mt-4 text-xs text-slate-400">{t.code}</p>}
                  {isTeacher && item.class_code && <p className="mt-1 font-mono text-lg tracking-wider text-violet-200">{item.class_code}</p>}
                  {isTeacher && !codeLoadError && !item.class_code && <p className="mt-4 text-xs text-slate-500">{t.codeUnavailable ?? t.loadError}</p>}
                  <Link href={`/classes/${item.id}`} className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-violet-400/30 bg-violet-500/10 px-4 text-sm font-semibold text-violet-100 hover:bg-violet-500/20">{t.open} <span aria-hidden="true" className="ms-2">→</span></Link>
                  {isTeacher && <div className="mt-3 flex gap-2">
                    <button type="button" disabled={Boolean(busyClassId)} onClick={() => { setClassNameDraft(item.name); setEditingClassId(item.id); }} className="min-h-10 flex-1 rounded-lg border border-white/10 px-3 text-sm text-slate-200 hover:bg-white/5 disabled:opacity-50">{t.edit}</button>
                  </div>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
