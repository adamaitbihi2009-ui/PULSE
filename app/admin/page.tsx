"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";

type DirectoryEntry = { user_id: string; first_name: string; last_name: string; role: "student" | "teacher" | "admin"; created_at: string; has_owned_classes: boolean };
type Overview = { account_count: number; class_count: number; course_count: number };
const copy: Record<Language, Record<string, string>> = {
  fr: { title: "Administration", subtitle: "Autorisez les comptes enseignants et consultez les rôles de la plateforme.", back: "Tableau de bord", loading: "Chargement…", retry: "Réessayer", unavailable: "Le panneau d’administration est indisponible. Vérifiez la migration SQL requise.", accessDenied: "Accès réservé aux administrateurs.", total: "Comptes", students: "Élèves", teachers: "Enseignants", admins: "Administrateurs", classes: "Classes", courses: "Cours", name: "Nom", role: "Rôle", created: "Créé le", action: "Action", student: "Élève", teacher: "Enseignant", admin: "Administrateur", approve: "Autoriser enseignant", revoke: "Retirer le rôle enseignant", transferNeeded: "Transférez ses classes avant de retirer son rôle.", saving: "Enregistrement…", success: "Le rôle a été modifié.", updateError: "Le rôle n’a pas pu être modifié.", self: "Vous", noUsers: "Aucun compte à afficher." },
  en: { title: "Administration", subtitle: "Authorize teacher accounts and review platform roles.", back: "Dashboard", loading: "Loading…", retry: "Try again", unavailable: "The admin panel is unavailable. Check the required SQL migration.", accessDenied: "This area is for administrators only.", total: "Accounts", students: "Students", teachers: "Teachers", admins: "Admins", classes: "Classes", courses: "Courses", name: "Name", role: "Role", created: "Created", action: "Action", student: "Student", teacher: "Teacher", admin: "Admin", approve: "Authorize teacher", revoke: "Remove teacher role", transferNeeded: "Transfer their classes before removing this role.", saving: "Saving…", success: "The role was updated.", updateError: "The role could not be updated.", self: "You", noUsers: "No accounts to display." },
  ar: { title: "الإدارة", subtitle: "اعتماد حسابات المعلمين ومراجعة أدوار المنصة.", back: "لوحة التحكم", loading: "جارٍ التحميل…", retry: "إعادة المحاولة", unavailable: "لوحة الإدارة غير متاحة. تحقق من ترحيل قاعدة البيانات المطلوب.", accessDenied: "هذا القسم مخصص للمسؤولين فقط.", total: "الحسابات", students: "الطلاب", teachers: "المعلمون", admins: "المسؤولون", classes: "الأقسام", courses: "الدروس", name: "الاسم", role: "الدور", created: "تاريخ الإنشاء", action: "إجراء", student: "طالب", teacher: "معلم", admin: "مسؤول", approve: "اعتماد كمعلم", revoke: "إزالة دور المعلم", transferNeeded: "انقل أقسامه قبل إزالة هذا الدور.", saving: "جارٍ الحفظ…", success: "تم تحديث الدور.", updateError: "تعذر تحديث الدور.", self: "أنت", noUsers: "لا توجد حسابات لعرضها." },
};

export default function AdminPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = copy[language];
  const [userId, setUserId] = useState("");
  const [rows, setRows] = useState<DirectoryEntry[]>([]);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError(false); setAccessDenied(false);
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) { router.replace("/login"); return; }
    setUserId(user.id);
    const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).single();
    if (profileError || profile?.role !== "admin") {
      setAccessDenied(true); setLoading(false); return;
    }
    const [directoryResult, overviewResult] = await Promise.all([
      supabase.rpc("get_admin_user_directory"),
      supabase.rpc("get_admin_platform_summary"),
    ]);
    if (directoryResult.error || overviewResult.error) setError(true);
    else {
      setRows((directoryResult.data ?? []) as DirectoryEntry[]);
      setOverview(((overviewResult.data ?? [])[0] ?? null) as Overview | null);
    }
    setLoading(false);
  }, [router]);

  useEffect(() => { const task = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(task); }, [load]);

  async function updateRole(target: DirectoryEntry, newRole: "student" | "teacher") {
    setBusyId(target.user_id); setNotice("");
    const { error: updateError } = await supabase.rpc("admin_set_profile_role", { target_user_id: target.user_id, target_role: newRole });
    if (updateError) setNotice(t.updateError);
    else { setNotice(t.success); await load(); }
    setBusyId("");
  }

  const counts = rows.reduce((acc, row) => { acc[row.role] += 1; return acc; }, { student: 0, teacher: 0, admin: 0 });
  const locale = language === "fr" ? "fr-FR" : language === "ar" ? "ar" : "en";
  if (loading) return <main dir={language === "ar" ? "rtl" : "ltr"} className="min-h-screen bg-[#080d1c] p-6 text-white"><p role="status" className="mx-auto mt-12 max-w-6xl text-slate-300">{t.loading}</p></main>;

  return <main dir={language === "ar" ? "rtl" : "ltr"} className="min-h-screen bg-[#080d1c] px-4 py-8 text-white sm:px-6 lg:px-10">
    <div className="mx-auto max-w-6xl">
      <Link href="/dashboard" className="text-sm text-violet-300 hover:text-white">← {t.back}</Link>
      <header className="mt-6 rounded-3xl border border-violet-400/15 bg-gradient-to-br from-violet-950/70 via-[#17182e] to-[#111a30] p-6 sm:p-8">
        <p className="text-xs font-semibold tracking-[0.2em] text-violet-200">PULSE</p>
        <h1 className="mt-3 text-3xl font-bold">{t.title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">{t.subtitle}</p>
      </header>
      {accessDenied && <p role="alert" className="mt-6 rounded-2xl border border-red-300/20 bg-red-400/5 p-5 text-sm text-red-100">{t.accessDenied}</p>}
      {error && <section role="alert" className="mt-6 rounded-2xl border border-amber-300/20 bg-amber-400/5 p-5 text-sm text-amber-100"><p>{t.unavailable}</p><button type="button" onClick={() => void load()} className="mt-3 underline">{t.retry}</button></section>}
      {notice && <p role="status" className="mt-5 rounded-xl border border-violet-300/20 bg-violet-400/5 p-4 text-sm text-violet-100">{notice}</p>}
      {!error && !accessDenied && <>
        <section aria-label={t.total} className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[[t.total, overview?.account_count ?? rows.length], [t.students, counts.student], [t.teachers, counts.teacher], [t.admins, counts.admin], [t.classes, overview?.class_count ?? 0], [t.courses, overview?.course_count ?? 0]].map(([label, value]) => <article key={String(label)} className="rounded-2xl border border-white/10 bg-[#111a30] p-5"><p className="text-sm text-slate-400">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p></article>)}
        </section>
        <section className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-[#111a30]">
          <div className="border-b border-white/10 px-5 py-4"><h2 className="font-semibold">{t.name}</h2></div>
          {!rows.length ? <p className="p-6 text-sm text-slate-400">{t.noUsers}</p> : <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-start text-sm"><thead className="bg-white/[0.03] text-slate-400"><tr><th className="px-5 py-3 text-start font-medium">{t.name}</th><th className="px-5 py-3 text-start font-medium">{t.role}</th><th className="px-5 py-3 text-start font-medium">{t.created}</th><th className="px-5 py-3 text-end font-medium">{t.action}</th></tr></thead><tbody className="divide-y divide-white/5">{rows.map((row) => <tr key={row.user_id}><td className="px-5 py-4 font-medium">{row.first_name} {row.last_name}{row.user_id === userId && <span className="ms-2 text-xs text-slate-400">({t.self})</span>}</td><td className="px-5 py-4 text-slate-300">{t[row.role]}</td><td className="px-5 py-4 text-slate-400">{new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(row.created_at))}</td><td className="px-5 py-4 text-end">{row.user_id !== userId && row.role !== "admin" && !(row.role === "teacher" && row.has_owned_classes) && <button type="button" disabled={busyId === row.user_id} onClick={() => void updateRole(row, row.role === "student" ? "teacher" : "student")} className="min-h-10 rounded-lg border border-violet-300/20 px-3 text-xs font-semibold text-violet-100 hover:bg-violet-500/10 disabled:opacity-50">{busyId === row.user_id ? t.saving : row.role === "student" ? t.approve : t.revoke}</button>}{row.role === "teacher" && row.has_owned_classes && <span className="text-xs text-slate-400">{t.transferNeeded}</span>}</td></tr>)}</tbody></table></div>}
        </section>
      </>}
    </div>
  </main>;
}
