
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";

type DirectoryEntry = {
  user_id: string;
  first_name: string;
  last_name: string;
  role: "student" | "teacher" | "admin";
  created_at: string;
  has_owned_classes: boolean;
};

type Overview = {
  account_count: number;
  class_count: number;
  course_count: number;
};

type Meeting = {
  meeting_id: string;
  class_id: string;
  class_name: string;
  meeting_title: string;
  starts_at: string;
  ends_at: string;
  meeting_status: string;
  host_user_id: string | null;
  host_first_name: string | null;
  host_last_name: string | null;
  host_email: string | null;
};

type Feedback = {
  feedback_id: string;
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  message: string;
  category: string;
  feedback_status: "new" | "in_review" | "resolved";
  admin_note: string | null;
  submitted_at: string;
};

const CONTACT_EMAIL = "tojizen.000@gmail.com";

const copy: Record<Language, Record<string, string>> = {
  fr: {
    title: "Administration",
    subtitle: "Gérez les comptes, les enseignants, les réunions et les retours des utilisateurs.",
    back: "Tableau de bord",
    loading: "Chargement…",
    retry: "Réessayer",
    unavailable: "Le panneau d’administration est indisponible. Vérifiez les migrations SQL et les autorisations.",
    accessDenied: "Accès réservé aux administrateurs.",
    total: "Comptes",
    students: "Élèves",
    teachers: "Enseignants",
    admins: "Administrateurs",
    classes: "Classes",
    courses: "Cours",
    name: "Nom",
    role: "Rôle",
    created: "Créé le",
    action: "Action",
    student: "Élève",
    teacher: "Enseignant",
    admin: "Administrateur",
    approve: "Autoriser enseignant",
    revoke: "Retirer le rôle enseignant",
    transferNeeded: "Transférez ses classes avant de retirer son rôle.",
    saving: "Enregistrement…",
    success: "Modification enregistrée.",
    updateError: "La modification a échoué.",
    self: "Vous",
    noUsers: "Aucun compte à afficher.",
    teacherSection: "Autoriser un enseignant par e-mail",
    teacherDescription: "L'adresse doit appartenir à un compte PULSE existant.",
    email: "Adresse e-mail",
    authorize: "Autoriser",
    teacherSuccess: "Le rôle enseignant a été attribué.",
    meetings: "Gestion des réunions",
    meeting: "Réunion",
    class: "Classe",
    date: "Date",
    currentHost: "Responsable actuel",
    noHost: "Aucun responsable",
    assignHost: "Attribuer un responsable par e-mail",
    hostPlaceholder: "E-mail du compte PULSE",
    assign: "Attribuer",
    hostSuccess: "Le responsable de la réunion a été modifié.",
    noMeetings: "Aucune réunion à afficher.",
    meetingError: "Impossible de charger les réunions.",
    feedback: "Retours des utilisateurs",
    feedbackDescription: "Consultez les messages et gérez leur état.",
    noFeedback: "Aucun retour reçu.",
    feedbackError: "Impossible de charger les retours.",
    sender: "Utilisateur",
    category: "Catégorie",
    message: "Message",
    submitted: "Envoyé le",
    status: "État",
    new: "Nouveau",
    in_review: "En cours",
    resolved: "Résolu",
    adminNote: "Note administrative",
    save: "Enregistrer",
    feedbackSuccess: "Le retour a été mis à jour.",
    general: "Général",
    bug: "Problème",
    suggestion: "Suggestion",
    other: "Autre",
    contact: "Contact officiel",
    contactDescription: "Pour toute question concernant PULSE :",
    noEmail: "Veuillez saisir une adresse e-mail valide.",
    allFields: "Veuillez remplir les champs nécessaires.",
    emailNotFound: "Aucun compte ne correspond à cette adresse.",
    hostError: "Impossible d'attribuer ce responsable. Vérifiez son appartenance à la classe.",
    feedbackUpdateError: "Impossible de mettre à jour ce retour.",
    refresh: "Actualiser",
  },
  en: {
    title: "Administration",
    subtitle: "Manage accounts, teachers, meetings and user feedback.",
    back: "Dashboard",
    loading: "Loading…",
    retry: "Try again",
    unavailable: "The admin panel is unavailable. Check SQL migrations and permissions.",
    accessDenied: "This area is for administrators only.",
    total: "Accounts",
    students: "Students",
    teachers: "Teachers",
    admins: "Admins",
    classes: "Classes",
    courses: "Courses",
    name: "Name",
    role: "Role",
    created: "Created",
    action: "Action",
    student: "Student",
    teacher: "Teacher",
    admin: "Admin",
    approve: "Authorize teacher",
    revoke: "Remove teacher role",
    transferNeeded: "Transfer their classes before removing this role.",
    saving: "Saving…",
    success: "Changes saved successfully.",
    updateError: "The update failed.",
    self: "You",
    noUsers: "No accounts to display.",
    teacherSection: "Authorize a teacher by email",
    teacherDescription: "The email must belong to an existing PULSE account.",
    email: "Email address",
    authorize: "Authorize",
    teacherSuccess: "Teacher role assigned successfully.",
    meetings: "Meeting management",
    meeting: "Meeting",
    class: "Class",
    date: "Date",
    currentHost: "Current host",
    noHost: "No host assigned",
    assignHost: "Assign a host by email",
    hostPlaceholder: "PULSE account email",
    assign: "Assign",
    hostSuccess: "Meeting host updated successfully.",
    noMeetings: "No meetings to display.",
    meetingError: "Could not load meetings.",
    feedback: "User feedback",
    feedbackDescription: "Review messages and manage their status.",
    noFeedback: "No feedback received.",
    feedbackError: "Could not load feedback.",
    sender: "User",
    category: "Category",
    message: "Message",
    submitted: "Submitted",
    status: "Status",
    new: "New",
    in_review: "In review",
    resolved: "Resolved",
    adminNote: "Admin note",
    save: "Save",
    feedbackSuccess: "Feedback updated successfully.",
    general: "General",
    bug: "Bug",
    suggestion: "Suggestion",
    other: "Other",
    contact: "Official contact",
    contactDescription: "For questions about PULSE:",
    noEmail: "Please enter a valid email address.",
    allFields: "Please complete the required fields.",
    emailNotFound: "No account was found for this email.",
    hostError: "Could not assign this host. Check that the account belongs to the class.",
    feedbackUpdateError: "Could not update this feedback.",
    refresh: "Refresh",
  },
  ar: {
    title: "الإدارة",
    subtitle: "إدارة الحسابات والمعلمين والاجتماعات وملاحظات المستخدمين.",
    back: "لوحة التحكم",
    loading: "جارٍ التحميل…",
    retry: "إعادة المحاولة",
    unavailable: "لوحة الإدارة غير متاحة. تحقق من ترحيلات SQL والصلاحيات.",
    accessDenied: "هذا القسم مخصص للمسؤولين فقط.",
    total: "الحسابات",
    students: "الطلاب",
    teachers: "المعلمون",
    admins: "المسؤولون",
    classes: "الأقسام",
    courses: "الدروس",
    name: "الاسم",
    role: "الدور",
    created: "تاريخ الإنشاء",
    action: "إجراء",
    student: "طالب",
    teacher: "معلم",
    admin: "مسؤول",
    approve: "اعتماد كمعلم",
    revoke: "إزالة دور المعلم",
    transferNeeded: "انقل أقسامه قبل إزالة هذا الدور.",
    saving: "جارٍ الحفظ…",
    success: "تم حفظ التغييرات بنجاح.",
    updateError: "تعذر تحديث البيانات.",
    self: "أنت",
    noUsers: "لا توجد حسابات لعرضها.",
    teacherSection: "اعتماد معلم باستعمال البريد الإلكتروني",
    teacherDescription: "يجب أن يكون البريد الإلكتروني مرتبطاً بحساب موجود في PULSE.",
    email: "البريد الإلكتروني",
    authorize: "اعتماد",
    teacherSuccess: "تم منح دور المعلم بنجاح.",
    meetings: "إدارة الاجتماعات",
    meeting: "الاجتماع",
    class: "القسم",
    date: "التاريخ",
    currentHost: "المسؤول الحالي",
    noHost: "لا يوجد مسؤول",
    assignHost: "تعيين مسؤول باستعمال البريد الإلكتروني",
    hostPlaceholder: "بريد حساب PULSE",
    assign: "تعيين",
    hostSuccess: "تم تحديث مسؤول الاجتماع.",
    noMeetings: "لا توجد اجتماعات لعرضها.",
    meetingError: "تعذر تحميل الاجتماعات.",
    feedback: "ملاحظات المستخدمين",
    feedbackDescription: "راجع الرسائل وقم بإدارة حالتها.",
    noFeedback: "لا توجد ملاحظات حالياً.",
    feedbackError: "تعذر تحميل الملاحظات.",
    sender: "المستخدم",
    category: "التصنيف",
    message: "الرسالة",
    submitted: "تاريخ الإرسال",
    status: "الحالة",
    new: "جديد",
    in_review: "قيد المراجعة",
    resolved: "تم الحل",
    adminNote: "ملاحظة الإدارة",
    save: "حفظ",
    feedbackSuccess: "تم تحديث الملاحظة بنجاح.",
    general: "عام",
    bug: "مشكلة",
    suggestion: "اقتراح",
    other: "أخرى",
    contact: "التواصل الرسمي",
    contactDescription: "للتواصل بخصوص منصة PULSE:",
    noEmail: "يرجى إدخال بريد إلكتروني صحيح.",
    allFields: "يرجى ملء الحقول المطلوبة.",
    emailNotFound: "لم يتم العثور على حساب بهذا البريد الإلكتروني.",
    hostError: "تعذر تعيين المسؤول. تحقق من عضويته في القسم.",
    feedbackUpdateError: "تعذر تحديث هذه الملاحظة.",
    refresh: "تحديث",
  },
};

const inputClass =
  "mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-3 py-2 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-violet-400";

const buttonClass =
  "min-h-11 rounded-xl border border-violet-300/20 bg-violet-500/10 px-4 py-2 text-sm font-semibold text-violet-100 transition hover:bg-violet-500/20 disabled:cursor-not-allowed disabled:opacity-50";

const cardClass =
  "rounded-2xl border border-white/10 bg-[#111a30] p-5";

function errorMessage(error: unknown) {
  if (error && typeof error === "object" && "message" in error) {
    return String(error.message);
  }
  return "";
}

export default function AdminPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = copy[language];
  const locale = language === "fr" ? "fr-FR" : language === "ar" ? "ar" : "en";
  const isArabic = language === "ar";

  const [userId, setUserId] = useState("");
  const [rows, setRows] = useState<DirectoryEntry[]>([]);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [feedbackRows, setFeedbackRows] = useState<Feedback[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [meetingError, setMeetingError] = useState(false);
  const [feedbackError, setFeedbackError] = useState(false);

  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");

  const [teacherEmail, setTeacherEmail] = useState("");
  const [teacherBusy, setTeacherBusy] = useState(false);

  const [hostEmails, setHostEmails] = useState<Record<string, string>>({});
  const [hostBusyId, setHostBusyId] = useState("");

  const [feedbackNotes, setFeedbackNotes] = useState<Record<string, string>>({});
  const [feedbackStatuses, setFeedbackStatuses] = useState<
    Record<string, "new" | "in_review" | "resolved">
  >({});
  const [feedbackBusyId, setFeedbackBusyId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    setAccessDenied(false);
    setMeetingError(false);
    setFeedbackError(false);
    setNotice("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    setUserId(user.id);

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profileError || profile?.role !== "admin") {
      setAccessDenied(true);
      setLoading(false);
      return;
    }

    const [
      directoryResult,
      overviewResult,
      meetingResult,
      feedbackResult,
    ] = await Promise.all([
      supabase.rpc("get_admin_user_directory"),
      supabase.rpc("get_admin_platform_summary"),
      supabase.rpc("get_admin_meeting_directory"),
      supabase.rpc("get_admin_feedback_directory"),
    ]);

    if (directoryResult.error || overviewResult.error) {
      setError(true);
    } else {
      setRows((directoryResult.data ?? []) as DirectoryEntry[]);
      setOverview(((overviewResult.data ?? [])[0] ?? null) as Overview | null);
    }

    if (meetingResult.error) {
      setMeetingError(true);
    } else {
      setMeetings((meetingResult.data ?? []) as Meeting[]);
    }

    if (feedbackResult.error) {
      setFeedbackError(true);
    } else {
      const feedback = (feedbackResult.data ?? []) as Feedback[];
      setFeedbackRows(feedback);

      setFeedbackNotes((previous) => {
        const next = { ...previous };
        feedback.forEach((item) => {
          if (!(item.feedback_id in next)) {
            next[item.feedback_id] = item.admin_note ?? "";
          }
        });
        return next;
      });

      setFeedbackStatuses((previous) => {
        const next = { ...previous };
        feedback.forEach((item) => {
          next[item.feedback_id] = item.feedback_status;
        });
        return next;
      });
    }

    setLoading(false);
  }, [router]);

  useEffect(() => {
    const task = window.setTimeout(() => {
      void load();
    }, 0);

    return () => window.clearTimeout(task);
  }, [load]);

  async function updateRole(
    target: DirectoryEntry,
    newRole: "student" | "teacher"
  ) {
    setBusyId(target.user_id);
    setNotice("");

    const { error: updateError } = await supabase.rpc(
      "admin_set_profile_role",
      {
        target_user_id: target.user_id,
        target_role: newRole,
      }
    );

    if (updateError) {
      setNotice(t.updateError);
    } else {
      setNotice(t.success);
      await load();
    }

    setBusyId("");
  }

  async function authorizeTeacher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");

    const email = teacherEmail.trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setNotice(t.noEmail);
      return;
    }

    setTeacherBusy(true);

    const { error: rpcError } = await supabase.rpc(
      "admin_authorize_teacher_by_email",
      { target_email: email }
    );

    if (rpcError) {
      const message = errorMessage(rpcError);
      setNotice(
        message.includes("No account was found")
          ? t.emailNotFound
          : t.updateError
      );
    } else {
      setNotice(t.teacherSuccess);
      setTeacherEmail("");
      await load();
    }

    setTeacherBusy(false);
  }

  async function assignHost(
    event: FormEvent<HTMLFormElement>,
    meetingId: string
  ) {
    event.preventDefault();
    setNotice("");

    const email = (hostEmails[meetingId] ?? "").trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setNotice(t.noEmail);
      return;
    }

    setHostBusyId(meetingId);

    const { error: rpcError } = await supabase.rpc(
      "admin_set_meeting_host_by_email",
      {
        target_meeting_id: meetingId,
        target_email: email,
      }
    );

    if (rpcError) {
      const message = errorMessage(rpcError);
      setNotice(
        message.includes("No account was found")
          ? t.emailNotFound
          : t.hostError
      );
    } else {
      setNotice(t.hostSuccess);
      setHostEmails((previous) => ({
        ...previous,
        [meetingId]: "",
      }));
      await load();
    }

    setHostBusyId("");
  }

  async function updateFeedback(item: Feedback) {
    setNotice("");
    setFeedbackBusyId(item.feedback_id);

    const note = feedbackNotes[item.feedback_id] ?? item.admin_note ?? "";
    const status =
      feedbackStatuses[item.feedback_id] ?? item.feedback_status;

    const { error: rpcError } = await supabase.rpc(
      "admin_update_feedback_status",
      {
        target_feedback_id: item.feedback_id,
        target_status: status,
        target_admin_note: note,
      }
    );

    if (rpcError) {
      setNotice(t.feedbackUpdateError);
    } else {
      setNotice(t.feedbackSuccess);
      await load();
    }

    setFeedbackBusyId("");
  }

  const counts = rows.reduce(
    (acc, row) => {
      acc[row.role] += 1;
      return acc;
    },
    { student: 0, teacher: 0, admin: 0 }
  );

  const dateFormat = (value: string) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  };

  if (loading) {
    return (
      <main
        dir={isArabic ? "rtl" : "ltr"}
        className="min-h-screen bg-[#080d1c] p-6 text-white"
      >
        <p role="status" className="mx-auto mt-12 max-w-6xl text-slate-300">
          {t.loading}
        </p>
      </main>
    );
  }

  return (
    <main
      dir={isArabic ? "rtl" : "ltr"}
      className="min-h-screen bg-[#080d1c] px-4 py-8 text-white sm:px-6 lg:px-10"
    >
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/dashboard"
            className="text-sm text-violet-300 hover:text-white"
          >
            ← {t.back}
          </Link>

          {!accessDenied && (
            <button
              type="button"
              onClick={() => void load()}
              className={buttonClass}
            >
              {t.refresh}
            </button>
          )}
        </div>

        <header className="mt-6 rounded-3xl border border-violet-400/15 bg-gradient-to-br from-violet-950/70 via-[#17182e] to-[#111a30] p-6 sm:p-8">
          <p className="text-xs font-semibold tracking-[0.2em] text-violet-200">
            PULSE
          </p>
          <h1 className="mt-3 text-3xl font-bold">{t.title}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
            {t.subtitle}
          </p>
        </header>

        {accessDenied && (
          <p
            role="alert"
            className="mt-6 rounded-2xl border border-red-300/20 bg-red-400/5 p-5 text-sm text-red-100"
          >
            {t.accessDenied}
          </p>
        )}

        {error && (
          <section
            role="alert"
            className="mt-6 rounded-2xl border border-amber-300/20 bg-amber-400/5 p-5 text-sm text-amber-100"
          >
            <p>{t.unavailable}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-3 underline"
            >
              {t.retry}
            </button>
          </section>
        )}

        {notice && !accessDenied && (
          <p
            role="status"
            className="mt-5 rounded-xl border border-violet-300/20 bg-violet-400/5 p-4 text-sm text-violet-100"
          >
            {notice}
          </p>
        )}

        {!error && !accessDenied && (
          <>
            {/* Platform overview */}
            <section
              aria-label={t.total}
              className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
            >
              {[
                [t.total, overview?.account_count ?? rows.length],
                [t.students, counts.student],
                [t.teachers, counts.teacher],
                [t.admins, counts.admin],
                [t.classes, overview?.class_count ?? 0],
                [t.courses, overview?.course_count ?? 0],
              ].map(([label, value]) => (
                <article key={String(label)} className={cardClass}>
                  <p className="text-sm text-slate-400">{label}</p>
                  <p className="mt-2 text-3xl font-bold">{value}</p>
                </article>
              ))}
            </section>

            {/* User directory */}
            <section className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-[#111a30]">
              <div className="border-b border-white/10 px-5 py-4">
                <h2 className="font-semibold">{t.name}</h2>
              </div>

              {!rows.length ? (
                <p className="p-6 text-sm text-slate-400">{t.noUsers}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-start text-sm">
                    <thead className="bg-white/[0.03] text-slate-400">
                      <tr>
                        <th className="px-5 py-3 text-start font-medium">
                          {t.name}
                        </th>
                        <th className="px-5 py-3 text-start font-medium">
                          {t.role}
                        </th>
                        <th className="px-5 py-3 text-start font-medium">
                          {t.created}
                        </th>
                        <th className="px-5 py-3 text-end font-medium">
                          {t.action}
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-white/5">
                      {rows.map((row) => (
                        <tr key={row.user_id}>
                          <td className="px-5 py-4 font-medium">
                            {row.first_name} {row.last_name}
                            {row.user_id === userId && (
                              <span className="ms-2 text-xs text-slate-400">
                                ({t.self})
                              </span>
                            )}
                          </td>

                          <td className="px-5 py-4 text-slate-300">
                            {t[row.role]}
                          </td>

                          <td className="px-5 py-4 text-slate-400">
                            {dateFormat(row.created_at)}
                          </td>

                          <td className="px-5 py-4 text-end">
                            {row.user_id !== userId &&
                              row.role !== "admin" &&
                              !(
                                row.role === "teacher" &&
                                row.has_owned_classes
                              ) && (
                                <button
                                  type="button"
                                  disabled={busyId === row.user_id}
                                  onClick={() =>
                                    void updateRole(
                                      row,
                                      row.role === "student"
                                        ? "teacher"
                                        : "student"
                                    )
                                  }
                                  className={buttonClass}
                                >
                                  {busyId === row.user_id
                                    ? t.saving
                                    : row.role === "student"
                                      ? t.approve
                                      : t.revoke}
                                </button>
                              )}

                            {row.role === "teacher" &&
                              row.has_owned_classes && (
                                <span className="text-xs text-slate-400">
                                  {t.transferNeeded}
                                </span>
                              )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Authorize teacher by email */}
            <section className={`mt-6 ${cardClass}`}>
              <h2 className="text-lg font-semibold">{t.teacherSection}</h2>
              <p className="mt-2 text-sm text-slate-400">
                {t.teacherDescription}
              </p>

              <form
                onSubmit={authorizeTeacher}
                className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
              >
                <label className="flex-1 text-sm text-slate-300">
                  {t.email}
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={320}
                    value={teacherEmail}
                    onChange={(event) => setTeacherEmail(event.target.value)}
                    placeholder="teacher@example.com"
                    className={inputClass}
                  />
                </label>

                <button
                  type="submit"
                  disabled={teacherBusy}
                  className={buttonClass}
                >
                  {teacherBusy ? t.saving : t.authorize}
                </button>
              </form>
            </section>

            {/* Meeting management */}
            <section className="mt-6">
              <div className="mb-4">
                <h2 className="text-xl font-bold">{t.meetings}</h2>
              </div>

              {meetingError ? (
                <div
                  role="alert"
                  className="rounded-2xl border border-amber-300/20 bg-amber-400/5 p-5 text-sm text-amber-100"
                >
                  <p>{t.meetingError}</p>
                  <button
                    type="button"
                    onClick={() => void load()}
                    className="mt-3 underline"
                  >
                    {t.retry}
                  </button>
                </div>
              ) : meetings.length === 0 ? (
                <div className={cardClass}>
                  <p className="text-sm text-slate-400">{t.noMeetings}</p>
                </div>
              ) : (
                <div className="grid gap-4">
                  {meetings.map((meeting) => (
                    <article key={meeting.meeting_id} className={cardClass}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="font-semibold">
                            {meeting.meeting_title}
                          </h3>
                          <p className="mt-1 text-sm text-slate-400">
                            {t.class}: {meeting.class_name}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {t.date}: {dateFormat(meeting.starts_at)}
                          </p>
                        </div>

                        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300">
                          {meeting.meeting_status}
                        </span>
                      </div>

                      <div className="mt-4 rounded-xl bg-[#080d1c] p-4">
                        <p className="text-xs text-slate-400">
                          {t.currentHost}
                        </p>
                        <p className="mt-1 text-sm font-medium">
                          {meeting.host_user_id
                            ? `${meeting.host_first_name ?? ""} ${meeting.host_last_name ?? ""}`.trim() ||
                              meeting.host_email ||
                              t.noHost
                            : t.noHost}
                        </p>
                        {meeting.host_email && (
                          <p className="mt-1 break-all text-xs text-slate-400">
                            {meeting.host_email}
                          </p>
                        )}
                      </div>

                      <form
                        onSubmit={(event) =>
                          void assignHost(event, meeting.meeting_id)
                        }
                        className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
                      >
                        <label className="flex-1 text-sm text-slate-300">
                          {t.assignHost}
                          <input
                            type="email"
                            autoComplete="email"
                            required
                            maxLength={320}
                            value={hostEmails[meeting.meeting_id] ?? ""}
                            onChange={(event) =>
                              setHostEmails((previous) => ({
                                ...previous,
                                [meeting.meeting_id]: event.target.value,
                              }))
                            }
                            placeholder={t.hostPlaceholder}
                            className={inputClass}
                          />
                        </label>

                        <button
                          type="submit"
                          disabled={hostBusyId === meeting.meeting_id}
                          className={buttonClass}
                        >
                          {hostBusyId === meeting.meeting_id
                            ? t.saving
                            : t.assign}
                        </button>
                      </form>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Feedback management */}
            <section className="mt-8">
              <div className="mb-4">
                <h2 className="text-xl font-bold">{t.feedback}</h2>
                <p className="mt-1 text-sm text-slate-400">
                  {t.feedbackDescription}
                </p>
              </div>

              {feedbackError ? (
                <div
                  role="alert"
                  className="rounded-2xl border border-amber-300/20 bg-amber-400/5 p-5 text-sm text-amber-100"
                >
                  <p>{t.feedbackError}</p>
                  <button
                    type="button"
                    onClick={() => void load()}
                    className="mt-3 underline"
                  >
                    {t.retry}
                  </button>
                </div>
              ) : feedbackRows.length === 0 ? (
                <div className={cardClass}>
                  <p className="text-sm text-slate-400">{t.noFeedback}</p>
                </div>
              ) : (
                <div className="grid gap-4">
                  {feedbackRows.map((item) => (
                    <article key={item.feedback_id} className={cardClass}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold">
                            {item.first_name || ""} {item.last_name || ""}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            {t.submitted}: {dateFormat(item.submitted_at)}
                          </p>
                        </div>

                        <span className="rounded-full border border-violet-300/20 bg-violet-400/10 px-3 py-1 text-xs text-violet-100">
                          {t[item.feedback_status]}
                        </span>
                      </div>

                      <div className="mt-4">
                        <p className="text-xs text-slate-400">
                          {t.category}
                        </p>
                        <p className="mt-1 text-sm">
                          {t[item.category] ?? item.category}
                        </p>
                      </div>

                      <div className="mt-4 rounded-xl bg-[#080d1c] p-4">
                        <p className="text-xs text-slate-400">{t.message}</p>
                        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-200">
                          {item.message}
                        </p>
                      </div>

                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <label className="text-sm text-slate-300">
                          {t.status}
                          <select
                            value={
                              feedbackStatuses[item.feedback_id] ??
                              item.feedback_status
                            }
                            onChange={(event) =>
                              setFeedbackStatuses((previous) => ({
                                ...previous,
                                [item.feedback_id]: event.target.value as
                                  | "new"
                                  | "in_review"
                                  | "resolved",
                              }))
                            }
                            className={inputClass}
                          >
                            <option value="new">{t.new}</option>
                            <option value="in_review">{t.in_review}</option>
                            <option value="resolved">{t.resolved}</option>
                          </select>
                        </label>

                        <label className="text-sm text-slate-300">
                          {t.adminNote}
                          <textarea
                            maxLength={2000}
                            rows={3}
                            value={
                              feedbackNotes[item.feedback_id] ??
                              item.admin_note ??
                              ""
                            }
                            onChange={(event) =>
                              setFeedbackNotes((previous) => ({
                                ...previous,
                                [item.feedback_id]: event.target.value,
                              }))
                            }
                            className={inputClass}
                          />
                        </label>
                      </div>

                      <div className="mt-4 flex justify-end">
                        <button
                          type="button"
                          disabled={feedbackBusyId === item.feedback_id}
                          onClick={() => void updateFeedback(item)}
                          className={buttonClass}
                        >
                          {feedbackBusyId === item.feedback_id
                            ? t.saving
                            : t.save}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Official contact */}
            <section className={`mt-8 ${cardClass}`}>
              <h2 className="font-semibold">{t.contact}</h2>
              <p className="mt-2 text-sm text-slate-400">
                {t.contactDescription}
              </p>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="mt-3 inline-block break-all text-sm font-semibold text-violet-300 underline underline-offset-4 hover:text-white"
              >
                {CONTACT_EMAIL}
              </a>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
