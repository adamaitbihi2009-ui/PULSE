"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";

type Role = "student" | "teacher" | "admin";

type ClassRow = {
  id: string;
  name: string;
};

type Meeting = {
  id: string;
  class_id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  status: "scheduled" | "live" | "ended" | "cancelled";
};

type ChatMessage = {
  message_id: string;
  first_name: string;
  last_name: string;
  message: string;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_mime_type: string | null;
  attachment_size: number | null;
  attachment_url?: string | null;
  created_at: string;
  is_own: boolean;
};

type ChatReport = {
  id: string;
  message_id: string;
  reason: string;
  created_at: string;
  resolved_at: string | null;
};

type AttendanceEntry = {
  first_name: string;
  last_name: string;
  joined_at: string;
  left_at: string | null;
};

const attendanceCopy: Record<
  Language,
  {
    title: string;
    empty: string;
    failed: string;
    refresh: string;
    joined: string;
    left: string;
  }
> = {
  fr: {
    title: "Présence",
    empty: "Aucune présence enregistrée.",
    failed: "La liste de présence n’a pas pu être chargée.",
    refresh: "Actualiser",
    joined: "Arrivée",
    left: "Départ",
  },
  en: {
    title: "Attendance",
    empty: "No attendance has been recorded.",
    failed: "Attendance could not be loaded.",
    refresh: "Refresh",
    joined: "Joined",
    left: "Left",
  },
  ar: {
    title: "الحضور",
    empty: "لم يتم تسجيل أي حضور.",
    failed: "تعذر تحميل سجل الحضور.",
    refresh: "تحديث",
    joined: "وقت الدخول",
    left: "وقت المغادرة",
  },
};

const attachmentCopy: Record<
  Language,
  {
    label: string;
    upload: string;
    uploading: string;
    invalidType: string;
    tooLarge: string;
    failed: string;
    success: string;
    maxSize: string;
  }
> = {
  fr: {
    label: "Fichier PDF ou PowerPoint",
    upload: "Partager le fichier",
    uploading: "Envoi du fichier…",
    invalidType: "Choisissez un fichier PDF, PPT ou PPTX.",
    tooLarge: "Le fichier doit faire 10 Mio maximum.",
    failed: "Le fichier n’a pas pu être partagé. Réessayez.",
    success: "Le fichier a été partagé avec la classe.",
    maxSize: "Maximum 10 Mio",
  },
  en: {
    label: "PDF or PowerPoint file",
    upload: "Share file",
    uploading: "Uploading file…",
    invalidType: "Choose a PDF, PPT, or PPTX file.",
    tooLarge: "The file must be 10 MiB or smaller.",
    failed: "The file could not be shared. Try again.",
    success: "The file was shared with the class.",
    maxSize: "Maximum 10 MiB",
  },
  ar: {
    label: "ملف PDF أو PowerPoint",
    upload: "مشاركة الملف",
    uploading: "جارٍ رفع الملف…",
    invalidType: "اختر ملف PDF أو PPT أو PPTX.",
    tooLarge: "يجب ألا يتجاوز حجم الملف 10 ميبيبايت.",
    failed: "تعذرت مشاركة الملف. أعد المحاولة.",
    success: "تمت مشاركة الملف مع القسم.",
    maxSize: "الحد الأقصى 10 ميبيبايت",
  },
};

const words: Record<Language, Record<string, string>> = {
  fr: {
    title: "Réunions",
    subtitle: "Planifiez des séances et consultez les réunions de vos classes.",
    back: "Tableau de bord",
    loading: "Chargement…",
    error: "Les réunions ne sont pas disponibles. Vérifiez le déploiement de la migration.",
    retry: "Réessayer",
    empty: "Aucune réunion planifiée.",
    create: "Planifier une réunion",
    name: "Titre",
    description: "Description (facultative)",
    class: "Classe",
    start: "Début",
    end: "Fin",
    save: "Planifier",
    cancel: "Annuler",
    createError: "La réunion n’a pas pu être planifiée.",
    scheduled: "Planifiée",
    live: "En direct",
    ended: "Terminée",
    cancelled: "Annulée",
    startAction: "Démarrer",
    endAction: "Terminer",
    cancelAction: "Annuler la réunion",
    join: "Rejoindre",
    presence: "Votre présence est enregistrée.",
    statusError: "Impossible de modifier le statut.",
    noClass: "Créez une classe avant de planifier une réunion.",
    dateError: "Vérifiez les dates et heures.",
    refresh: "Actualiser",
    chat: "Discussion de classe",
    message: "Écrire un message",
    send: "Envoyer",
    chatError: "La discussion n’a pas pu être chargée.",
    classmate: "Membre de la classe",
    chatClosed: "La discussion est fermée en dehors de la séance.",
    report: "Signaler",
    reason: "Motif du signalement",
    reportSent: "Signalement transmis à l’enseignant.",
    reportError: "Le signalement n’a pas pu être transmis.",
    reports: "Signalements à examiner",
    reviewed: "Traité",
    review: "Marquer comme traité",
    own: "Vous",
    noReports: "Aucun signalement à examiner.",
  },
  en: {
    title: "Meetings",
    subtitle: "Schedule sessions and view meetings for your classes.",
    back: "Dashboard",
    loading: "Loading…",
    error: "Meetings are unavailable. Check that the migration is deployed.",
    retry: "Try again",
    empty: "No meetings are scheduled.",
    create: "Schedule a meeting",
    name: "Title",
    description: "Description (optional)",
    class: "Class",
    start: "Starts",
    end: "Ends",
    save: "Schedule",
    cancel: "Cancel",
    createError: "The meeting could not be scheduled.",
    scheduled: "Scheduled",
    live: "Live",
    ended: "Ended",
    cancelled: "Cancelled",
    startAction: "Start",
    endAction: "End",
    cancelAction: "Cancel meeting",
    join: "Join",
    presence: "Your attendance is recorded.",
    statusError: "The meeting status could not be changed.",
    noClass: "Create a class before scheduling a meeting.",
    dateError: "Check the meeting dates and times.",
    refresh: "Refresh",
    chat: "Class chat",
    message: "Write a message",
    send: "Send",
    chatError: "Chat messages could not be loaded.",
    classmate: "Class member",
    chatClosed: "Chat is closed outside the session.",
    report: "Report",
    reason: "Report reason",
    reportSent: "Your report was sent to the teacher.",
    reportError: "Your report could not be sent.",
    reports: "Reports to review",
    reviewed: "Reviewed",
    review: "Mark reviewed",
    own: "You",
    noReports: "No reports to review.",
  },
  ar: {
    title: "الاجتماعات",
    subtitle: "جدول الجلسات واعرض اجتماعات أقسامك.",
    back: "لوحة التحكم",
    loading: "جارٍ التحميل…",
    error: "الاجتماعات غير متاحة. تحقق من نشر الترحيل.",
    retry: "إعادة المحاولة",
    empty: "لا توجد اجتماعات مجدولة.",
    create: "جدولة اجتماع",
    name: "العنوان",
    description: "الوصف (اختياري)",
    class: "القسم",
    start: "البداية",
    end: "النهاية",
    save: "جدولة",
    cancel: "إلغاء",
    createError: "تعذّرت جدولة الاجتماع.",
    scheduled: "مجدول",
    live: "مباشر",
    ended: "منتهٍ",
    cancelled: "ملغى",
    startAction: "بدء",
    endAction: "إنهاء",
    cancelAction: "إلغاء الاجتماع",
    join: "انضمام",
    presence: "تم تسجيل حضورك.",
    statusError: "تعذّر تغيير حالة الاجتماع.",
    noClass: "أنشئ قسمًا قبل جدولة اجتماع.",
    dateError: "تحقق من تاريخ ووقت الاجتماع.",
    refresh: "تحديث",
    chat: "محادثة القسم",
    message: "اكتب رسالة",
    send: "إرسال",
    chatError: "تعذّر تحميل رسائل المحادثة.",
    classmate: "عضو في القسم",
    chatClosed: "المحادثة مغلقة خارج وقت الجلسة.",
    report: "إبلاغ",
    reason: "سبب الإبلاغ",
    reportSent: "تم إرسال الإبلاغ إلى الأستاذ.",
    reportError: "تعذّر إرسال الإبلاغ.",
    reports: "بلاغات للمراجعة",
    reviewed: "تمت المراجعة",
    review: "تحديد كمراجع",
    own: "أنت",
    noReports: "لا توجد بلاغات للمراجعة.",
  },
};

const statusLabel = (
  status: Meeting["status"],
  translations: Record<string, string>
) => translations[status];

export default function MeetingsClient() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = words[language];

  const [role, setRole] = useState<Role | null>(null);
  const [userId, setUserId] = useState("");
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [classNames, setClassNames] = useState<Record<string, string>>({});
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [selectedId, setSelectedId] = useState("");

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [reports, setReports] = useState<ChatReport[]>([]);
  const [attendanceRows, setAttendanceRows] = useState<AttendanceEntry[]>([]);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceError, setAttendanceError] = useState(false);

  const [reportingId, setReportingId] = useState("");
  const [reportReason, setReportReason] = useState("");
  const [reportedIds, setReportedIds] = useState<string[]>([]);
  const [chatText, setChatText] = useState("");
  const [chatFile, setChatFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [chatError, setChatError] = useState(false);

  const [loading, setLoading] = useState(true);
  const [clockMs, setClockMs] = useState(0);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [classId, setClassId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const selected = useMemo(
    () => meetings.find((meeting) => meeting.id === selectedId) ?? null,
    [meetings, selectedId]
  );

  const canManage = role === "teacher" || role === "admin";

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);

    let stage = "authentication";

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) {
        throw authError;
      }

      if (!user) {
        router.replace("/login");
        return;
      }

      setUserId(user.id);

      stage = "profile";

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profileError) {
        throw profileError;
      }

      if (
        !profile ||
        !["student", "teacher", "admin"].includes(profile.role)
      ) {
        throw new Error("Invalid or missing profile role");
      }

      const nextRole = profile.role as Role;
      setRole(nextRole);

      let classRows: ClassRow[] = [];

      if (nextRole === "student") {
        stage = "student_class_memberships";

        const { data: memberships, error: memberError } = await supabase
          .from("class_members")
          .select("class_id")
          .eq("student_id", user.id);

        if (memberError) {
          throw memberError;
        }

        const classIds = [
          ...new Set(
            (memberships ?? [])
              .map((item) => item.class_id as string)
              .filter(Boolean)
          ),
        ];

        if (classIds.length > 0) {
          stage = "student_classes";

          const { data, error: classError } = await supabase
            .from("classes")
            .select("id,name")
            .in("id", classIds)
            .order("name", { ascending: true });

          if (classError) {
            throw classError;
          }

          classRows = (data ?? []) as ClassRow[];
        }
      } else {
        stage = "teacher_admin_classes";

        const { data, error: classError } = await supabase
          .from("classes")
          .select("id,name")
          .order("name", { ascending: true });

        if (classError) {
          throw classError;
        }

        classRows = (data ?? []) as ClassRow[];
      }

      setClasses(classRows);
      setClassNames(
        Object.fromEntries(classRows.map((item) => [item.id, item.name]))
      );
      setClassId((current) =>
        current && classRows.some((item) => item.id === current)
          ? current
          : classRows[0]?.id ?? ""
      );

      stage = "class_meetings";

      const { data: rows, error: meetingError } = await supabase
        .from("class_meetings")
        .select(
          "id,class_id,title,description,starts_at,ends_at,status"
        )
        .order("starts_at", { ascending: true });

      if (meetingError) {
        throw meetingError;
      }

      const nextRows = (rows ?? []) as Meeting[];
      setMeetings(nextRows);

      setSelectedId((current) =>
        current && nextRows.some((meeting) => meeting.id === current)
          ? current
          : nextRows[0]?.id ?? ""
      );
    } catch (err) {
      const details =
        err && typeof err === "object"
          ? (err as {
              message?: string;
              code?: string;
              details?: string;
              hint?: string;
            })
          : null;

      console.error("PULSE meetings loading failed:", {
        stage,
        message:
          details?.message ??
          (err instanceof Error ? err.message : String(err)),
        code: details?.code,
        details: details?.details,
        hint: details?.hint,
        originalError: err,
      });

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
    let interval = 0;

    const timeout = window.setTimeout(() => {
      setClockMs(Date.now());
      interval = window.setInterval(() => {
        setClockMs(Date.now());
      }, 30_000);
    }, 0);

    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
    };
  }, []);

  const loadChat = useCallback(
    async (meetingId: string) => {
      setChatError(false);

      const { data, error: queryError } = await supabase.rpc(
        "get_meeting_chat",
        { target_meeting_id: meetingId }
      );

      if (queryError) {
        setChatError(true);
        return;
      }

      const rows = (data ?? []) as ChatMessage[];

      const withLinks = await Promise.all(
        rows.map(async (row) => {
          if (!row.attachment_path) return row;

          const { data: signed, error: signedError } = await supabase.storage
            .from("meeting-chat-files")
            .createSignedUrl(row.attachment_path, 60);

          if (signedError || !signed?.signedUrl) {
            throw signedError ?? new Error("Attachment is unavailable");
          }

          return { ...row, attachment_url: signed.signedUrl };
        })
      ).catch(() => null);

      if (!withLinks) {
        setChatError(true);
        return;
      }

      setChatMessages(withLinks as ChatMessage[]);

      if (canManage) {
        const { data: reportRows, error: reportError } = await supabase
          .from("meeting_chat_reports")
          .select("id,message_id,reason,created_at,resolved_at")
          .eq("meeting_id", meetingId)
          .order("created_at", { ascending: false });

        if (reportError) {
          setChatError(true);
        } else {
          setReports((reportRows ?? []) as ChatReport[]);
        }
      } else {
        setReports([]);
      }
    },
    [canManage]
  );

  const loadMeetingAttendance = useCallback(async (meetingId: string) => {
    setAttendanceLoading(true);
    setAttendanceError(false);

    const { data, error: queryError } = await supabase.rpc(
      "get_meeting_attendance",
      { target_meeting_id: meetingId }
    );

    if (queryError) {
      setAttendanceError(true);
      setAttendanceRows([]);
    } else {
      setAttendanceRows((data ?? []) as AttendanceEntry[]);
    }

    setAttendanceLoading(false);
  }, []);

  useEffect(() => {
    if (!selected || !canManage) return;

    const task = window.setTimeout(() => {
      void loadMeetingAttendance(selected.id);
    }, 0);

    return () => window.clearTimeout(task);
  }, [selected, canManage, loadMeetingAttendance]);

  useEffect(() => {
    if (!selected) return;

    const task = window.setTimeout(() => {
      void loadChat(selected.id);
    }, 0);

    const channel = supabase
      .channel(`meeting-chat-${selected.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "meeting_chat_messages",
          filter: `meeting_id=eq.${selected.id}`,
        },
        () => {
          void loadChat(selected.id);
        }
      )
      .subscribe();

    return () => {
      window.clearTimeout(task);
      void supabase.removeChannel(channel);
    };
  }, [selected, loadChat]);

  async function schedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");

    if (!classId || !userId || !title.trim()) {
      setNotice(t.createError);
      return;
    }

    setBusy(true);

    try {
      const start = new Date();
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

      const { data: newMeeting, error: insertError } = await supabase
        .from("class_meetings")
        .insert({
          class_id: classId,
          teacher_id: userId,
          title: title.trim(),
          description: description.trim() || null,
          starts_at: start.toISOString(),
          ends_at: end.toISOString(),
        })
        .select("id")
        .single();

      if (insertError) {
        console.error("PULSE meeting creation error:", insertError);
        setNotice(
          `${t.createError} (${insertError.code ?? "ERROR"}): ${insertError.message}`
        );
        return;
      }

      setShowForm(false);
      setTitle("");
      setDescription("");

      router.push(`/meetings/${newMeeting.id}/room`);
    } catch (err) {
      console.error("PULSE meeting creation error:", err);
      setNotice(t.createError);
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(status: "live" | "ended" | "cancelled") {
    if (!selected) return;

    setBusy(true);
    setNotice("");

    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    const accessToken = sessionData.session?.access_token;

    if (sessionError || !accessToken) {
      setNotice(t.statusError);
      setBusy(false);
      return;
    }

    try {
      const response = await fetch("/api/meetings/status", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ meetingId: selected.id, status }),
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Meeting status update failed");
      }

      await load();
    } catch (err) {
      console.error("PULSE meeting status error:", err);
      setNotice(t.statusError);
    } finally {
      setBusy(false);
    }
  }

  async function sendChatMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const message = chatText.trim();

    if (!selected || !userId || !message) return;

    setBusy(true);

    const { error: insertError } = await supabase.rpc(
      "send_meeting_chat_message",
      {
        target_meeting_id: selected.id,
        target_message: message,
      }
    );

    if (insertError) {
      setNotice(t.chatError);
    } else {
      setChatText("");
      await loadChat(selected.id);
    }

    setBusy(false);
  }

  async function shareChatFile() {
    if (!selected || !chatFile) return;

    const extension = chatFile.name.split(".").pop()?.toLowerCase();

    const mimeByExtension: Record<string, string> = {
      pdf: "application/pdf",
      ppt: "application/vnd.ms-powerpoint",
      pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    };

    const mimeType = extension ? mimeByExtension[extension] : undefined;

    if (!mimeType || (chatFile.type && chatFile.type !== mimeType)) {
      setNotice(attachmentCopy[language].invalidType);
      return;
    }

    if (chatFile.size < 1 || chatFile.size > 10 * 1024 * 1024) {
      setNotice(attachmentCopy[language].tooLarge);
      return;
    }

    setBusy(true);
    setNotice("");

    const safeName = chatFile.name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9._-]/g, "_")
      .replace(/^\.+/, "")
      .slice(-120) || `attachment.${extension}`;

    const path = `${selected.id}/${crypto.randomUUID()}-${safeName}`;
    let uploaded = false;

    try {
      const { error: uploadError } = await supabase.storage
        .from("meeting-chat-files")
        .upload(path, chatFile, {
          contentType: mimeType,
          upsert: false,
        });

      if (uploadError) throw uploadError;

      uploaded = true;

      const { error: linkError } = await supabase.rpc(
        "send_meeting_chat_attachment",
        {
          target_meeting_id: selected.id,
          target_path: path,
          target_file_name: chatFile.name,
          target_mime_type: mimeType,
          target_size: chatFile.size,
        }
      );

      if (linkError) throw linkError;

      setChatFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setNotice(attachmentCopy[language].success);
      await loadChat(selected.id);
    } catch (err) {
      console.error("PULSE meeting attachment error:", err);

      if (uploaded) {
        await supabase.storage
          .from("meeting-chat-files")
          .remove([path]);
      }

      setNotice(attachmentCopy[language].failed);
    } finally {
      setBusy(false);
    }
  }

  async function reportChatMessage(
    event: FormEvent<HTMLFormElement>,
    messageId: string
  ) {
    event.preventDefault();

    if (!reportReason.trim()) return;

    setBusy(true);
    setNotice("");

    const { error: reportError } = await supabase.rpc(
      "report_meeting_chat_message",
      {
        target_message_id: messageId,
        target_reason: reportReason.trim(),
      }
    );

    if (reportError) {
      setNotice(t.reportError);
    } else {
      setReportedIds((ids) => [...ids, messageId]);
      setReportingId("");
      setReportReason("");
      setNotice(t.reportSent);

      if (selected) {
        await loadChat(selected.id);
      }
    }

    setBusy(false);
  }

  async function reviewChatReport(report: ChatReport) {
    if (!selected) return;

    setBusy(true);

    const { error: updateError } = await supabase
      .from("meeting_chat_reports")
      .update({
        resolved_at: new Date().toISOString(),
        reviewed_by: userId,
      })
      .eq("id", report.id);

    if (updateError) {
      setNotice(t.statusError);
    } else {
      await loadChat(selected.id);
    }

    setBusy(false);
  }

  const canChat = Boolean(
    selected &&
      ["scheduled", "live"].includes(selected.status) &&
      clockMs >= new Date(selected.starts_at).getTime() - 20 * 60_000 &&
      clockMs <= new Date(selected.ends_at).getTime() + 30 * 60_000 &&
      (role === "student" ||
        (canManage &&
          classes.some((item) => item.id === selected.class_id)))
  );

  if (loading) {
    return (
      <main
        dir={language === "ar" ? "rtl" : "ltr"}
        className="min-h-screen bg-[#080d1c] p-6 text-white"
      >
        <p
          role="status"
          className="mx-auto mt-12 max-w-6xl text-slate-300"
        >
          {t.loading}
        </p>
      </main>
    );
  }

  return (
    <main
      dir={language === "ar" ? "rtl" : "ltr"}
      className="min-h-screen bg-[#080d1c] px-4 py-8 text-white sm:px-6 lg:px-10"
    >
      <div className="mx-auto max-w-6xl">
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
          </div>

          {canManage && (
            <button
              type="button"
              disabled={!classes.length}
              onClick={() => {
                          setShowForm(true);
                setNotice("");
              }}
              className="min-h-11 rounded-xl bg-violet-500 px-5 py-3 text-sm font-semibold hover:bg-violet-400 disabled:opacity-50"
            >
              + {t.create}
            </button>
          )}
        </header>

        {notice && (
          <p
            role="status"
            className="mt-4 rounded-xl border border-violet-300/20 bg-violet-400/5 p-4 text-sm text-violet-100"
          >
            {notice}
          </p>
        )}

        {error ? (
          <section
            role="alert"
            className="mt-6 rounded-2xl border border-red-400/20 bg-red-400/5 p-5"
          >
            <p>{t.error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-3 rounded-lg border border-white/15 px-4 py-2 text-sm"
            >
              {t.retry}
            </button>
          </section>
        ) : (
          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(250px,0.8fr)_minmax(0,1.7fr)]">
            <section className="rounded-2xl border border-white/10 bg-[#111a30] p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">{t.title}</h2>
                <button
                  type="button"
                  onClick={() => void load()}
                  className="rounded-lg px-3 py-2 text-xs text-violet-200 hover:bg-white/5"
                >
                  {t.refresh}
                </button>
              </div>

              {!meetings.length ? (
                <p className="mt-5 rounded-xl border border-dashed border-white/10 p-5 text-sm text-slate-400">
                  {t.empty}
                </p>
              ) : (
                <ul className="mt-4 space-y-2">
                  {meetings.map((meeting) => (
                    <li key={meeting.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(meeting.id)}
                        className={`w-full rounded-xl border p-4 text-start ${
                          meeting.id === selectedId
                            ? "border-violet-300/40 bg-violet-500/10"
                            : "border-white/5 bg-[#080d1c]/60 hover:border-white/15"
                        }`}
                      >
                        <span className="flex items-start justify-between gap-3">
                          <span className="font-medium">
                            {meeting.title}
                          </span>
                          <span className="shrink-0 rounded-full bg-white/5 px-2 py-1 text-[11px]">
                            {statusLabel(meeting.status, t)}
                          </span>
                        </span>

                        <span className="mt-2 block text-xs text-slate-400">
                          {classNames[meeting.class_id] ?? t.class}
                        </span>

                        <time
                          dateTime={meeting.starts_at}
                          className="mt-1 block text-xs text-slate-500"
                        >
                          {new Intl.DateTimeFormat(
                            language === "fr"
                              ? "fr-FR"
                              : language === "ar"
                                ? "ar"
                                : "en",
                            { dateStyle: "medium", timeStyle: "short" }
                          ).format(new Date(meeting.starts_at))}
                        </time>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="min-w-0 rounded-2xl border border-white/10 bg-[#111a30] p-5 sm:p-7">
              {!selected ? (
                <p className="text-sm text-slate-400">{t.empty}</p>
              ) : (
                <>
                  <p className="text-xs uppercase tracking-wider text-violet-300">
                    {classNames[selected.class_id] ?? t.class}
                  </p>

                  <h2 className="mt-2 text-2xl font-bold">
                    {selected.title}
                  </h2>

                  {selected.description && (
                    <p className="mt-2 text-sm leading-6 text-slate-400">
                      {selected.description}
                    </p>
                  )}

                  <div className="mt-4 grid gap-3 text-sm text-slate-300 sm:grid-cols-2">
                    <p>
                      {t.start}:{" "}
                      {new Intl.DateTimeFormat(
                        language === "fr"
                          ? "fr-FR"
                          : language === "ar"
                            ? "ar"
                            : "en",
                        { dateStyle: "medium", timeStyle: "short" }
                      ).format(new Date(selected.starts_at))}
                    </p>
                    <p>
                      {t.end}:{" "}
                      {new Intl.DateTimeFormat(
                        language === "fr"
                          ? "fr-FR"
                          : language === "ar"
                            ? "ar"
                            : "en",
                        { dateStyle: "medium", timeStyle: "short" }
                      ).format(new Date(selected.ends_at))}
                    </p>
                  </div>

                  {canManage &&
                    (role === "admin" ||
                      classes.some(
                        (item) => item.id === selected.class_id
                      )) && (
                      <div className="mt-5 flex flex-wrap gap-2">
                        {selected.status === "scheduled" && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void updateStatus("live")}
                              className="min-h-10 rounded-lg bg-emerald-500/15 px-4 text-sm font-semibold text-emerald-200 disabled:opacity-50"
                            >
                              {t.startAction}
                            </button>

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void updateStatus("cancelled")}
                              className="min-h-10 rounded-lg bg-red-500/10 px-4 text-sm font-semibold text-red-200 disabled:opacity-50"
                            >
                              {t.cancelAction}
                            </button>
                          </>
                        )}

                        {selected.status === "live" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void updateStatus("ended")}
                            className="min-h-10 rounded-lg bg-amber-500/15 px-4 text-sm font-semibold text-amber-100 disabled:opacity-50"
                          >
                            {t.endAction}
                          </button>
                        )}
                      </div>
                    )}

                  {(role === "student" ||
                    (canManage &&
                      classes.some(
                        (item) => item.id === selected.class_id
                      ))) &&
                    ["scheduled", "live"].includes(selected.status) && (
                      <div className="mt-6 border-t border-white/10 pt-5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            router.push(`/meetings/${selected.id}/room`)
                          }
                          className="min-h-11 rounded-xl bg-violet-500 px-5 text-sm font-semibold hover:bg-violet-400 disabled:opacity-50"
                        >
                          {t.join}
                        </button>
                      </div>
                    )}

                  {canManage && (
                    <section className="mt-6 border-t border-white/10 pt-5">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-semibold">
                          {attendanceCopy[language].title}
                        </h3>
                        <button
                          type="button"
                          onClick={() =>
                            void loadMeetingAttendance(selected.id)
                          }
                          className="rounded-lg px-3 py-2 text-xs text-violet-200 hover:bg-white/5"
                        >
                          {attendanceCopy[language].refresh}
                        </button>
                      </div>

                      {attendanceLoading ? (
                        <p
                          role="status"
                          className="mt-3 text-sm text-slate-400"
                        >
                          {t.loading}
                        </p>
                      ) : attendanceError ? (
                        <div role="alert" className="mt-3 text-sm text-red-200">
                          <p>{attendanceCopy[language].failed}</p>
                          <button
                            type="button"
                            onClick={() =>
                              void loadMeetingAttendance(selected.id)
                            }
                            className="mt-2 underline"
                          >
                            {t.retry}
                          </button>
                        </div>
                      ) : !attendanceRows.length ? (
                        <p className="mt-3 rounded-xl border border-dashed border-white/10 p-4 text-sm text-slate-400">
                          {attendanceCopy[language].empty}
                        </p>
                      ) : (
                        <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto">
                          {attendanceRows.map((row, index) => (
                            <li
                              key={`${row.joined_at}-${index}`}
                              className="flex flex-wrap justify-between gap-3 rounded-xl border border-white/5 bg-[#080d1c]/60 p-3 text-sm"
                            >
                              <span className="font-medium">
                                {row.first_name} {row.last_name}
                              </span>

                              <span className="text-xs text-slate-400">
                                {attendanceCopy[language].joined}:{" "}
                                {new Intl.DateTimeFormat(
                                  language === "fr"
                                    ? "fr-FR"
                                    : language === "ar"
                                      ? "ar"
                                      : "en",
                                  { dateStyle: "short", timeStyle: "short" }
                                ).format(new Date(row.joined_at))}

                                {row.left_at
                                  ? ` · ${attendanceCopy[language].left}: ${new Intl.DateTimeFormat(
                                      language === "fr"
                                        ? "fr-FR"
                                        : language === "ar"
                                          ? "ar"
                                          : "en",
                                      { dateStyle: "short", timeStyle: "short" }
                                    ).format(new Date(row.left_at))}`
                                  : ""}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  )}

                  <section className="mt-6 border-t border-white/10 pt-5">
                    <h3 className="font-semibold">{t.chat}</h3>

                    {chatError ? (
                      <div role="alert" className="mt-3 text-sm text-red-200">
                        <p>{t.chatError}</p>
                        <button
                          type="button"
                          onClick={() => void loadChat(selected.id)}
                          className="mt-2 underline"
                        >
                          {t.retry}
                        </button>
                      </div>
                    ) : (
                      <ol
                        aria-live="polite"
                        className="mt-3 max-h-72 space-y-2 overflow-y-auto"
                      >
                        {chatMessages.map((item) => (
                          <li
                            key={item.message_id}
                            className="rounded-xl border border-white/5 bg-[#080d1c]/70 p-3"
                          >
                            <div className="flex justify-between gap-3 text-xs text-slate-400">
                              <span>
                                {item.is_own
                                  ? t.own
                                  : `${item.first_name} ${item.last_name}`}
                              </span>
                              <time dateTime={item.created_at}>
                                {new Intl.DateTimeFormat(
                                  language === "fr"
                                    ? "fr-FR"
                                    : language === "ar"
                                      ? "ar"
                                      : "en",
                                  { timeStyle: "short" }
                                ).format(new Date(item.created_at))}
                              </time>
                            </div>

                            {item.attachment_path ? (
                              <a
                                href={item.attachment_url ?? undefined}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-2 inline-flex max-w-full items-center gap-2 break-all text-sm text-violet-200 underline underline-offset-2"
                              >
                                {item.attachment_name}
                                <span className="text-xs text-slate-500">
                                  (
                                  {item.attachment_size
                                    ? `${(
                                        item.attachment_size / 1048576
                                      ).toFixed(1)} MiB`
                                    : ""}
                                  )
                                </span>
                              </a>
                            ) : (
                              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-200">
                                {item.message}
                              </p>
                            )}

                            {!item.is_own &&
                              role === "student" &&
                              !reportedIds.includes(item.message_id) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReportingId(item.message_id);
                                    setReportReason("");
                                  }}
                                  className="mt-2 text-xs text-amber-200 underline"
                                >
                                  {t.report}
                                </button>
                              )}

                            {reportingId === item.message_id && (
                              <form
                                onSubmit={(event) =>
                                  void reportChatMessage(
                                    event,
                                    item.message_id
                                  )
                                }
                                className="mt-3 space-y-2"
                              >
                                <label
                                  className="sr-only"
                                  htmlFor={`report-reason-${item.message_id}`}
                                >
                                  {t.reason}
                                </label>

                                <textarea
                                  id={`report-reason-${item.message_id}`}
                                  required
                                  maxLength={1000}
                                  value={reportReason}
                                  onChange={(event) =>
                                    setReportReason(event.target.value)
                                  }
                                  className="min-h-20 w-full rounded-lg border border-white/10 bg-[#111a30] p-3 text-sm"
                                  placeholder={t.reason}
                                />

                                <div className="flex gap-2">
                                  <button
                                    type="submit"
                                    disabled={busy || !reportReason.trim()}
                                    className="rounded-lg bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-100 disabled:opacity-50"
                                  >
                                    {t.report}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setReportingId("")}
                                    className="rounded-lg px-3 py-2 text-xs text-slate-400"
                                  >
                                    {t.cancel}
                                  </button>
                                </div>
                              </form>
                            )}
                          </li>
                        ))}
                      </ol>
                    )}

                    {canChat ? (
                      <div className="mt-3 space-y-3">
                        <form
                          onSubmit={sendChatMessage}
                          className="flex flex-col gap-2 sm:flex-row"
                        >
                          <label
                            className="sr-only"
                            htmlFor="meeting-chat-message"
                          >
                            {t.message}
                          </label>

                          <input
                            id="meeting-chat-message"
                            required
                            maxLength={2000}
                            value={chatText}
                            onChange={(event) =>
                              setChatText(event.target.value)
                            }
                            className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#080d1c] px-3 text-sm"
                          />

                          <button
                            type="submit"
                            disabled={busy || !chatText.trim()}
                            className="min-h-11 rounded-xl bg-violet-500 px-4 text-sm font-semibold disabled:opacity-50"
                          >
                            {t.send}
                          </button>
                        </form>

                        <div className="flex flex-col gap-2 rounded-xl border border-white/5 bg-[#080d1c]/60 p-3 sm:flex-row sm:items-center">
                          <div className="min-w-0 flex-1">
                            <label
                              htmlFor="meeting-chat-file"
                              className="block text-xs font-medium text-slate-300"
                            >
                              {attachmentCopy[language].label}
                            </label>

                            <input
                              ref={fileInputRef}
                              id="meeting-chat-file"
                              type="file"
                              accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                              onChange={(event) =>
                                setChatFile(event.target.files?.[0] ?? null)
                              }
                              className="mt-2 block w-full text-xs text-slate-400 file:me-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-xs file:font-medium file:text-white"
                            />

                            <p className="mt-1 text-[11px] text-slate-500">
                              {attachmentCopy[language].maxSize}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={busy || !chatFile}
                            onClick={() => void shareChatFile()}
                            className="min-h-10 shrink-0 rounded-lg border border-violet-300/20 px-3 text-sm font-semibold text-violet-100 disabled:opacity-40"
                          >
                            {busy
                              ? attachmentCopy[language].uploading
                              : attachmentCopy[language].upload}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-slate-400">
                        {t.chatClosed}
                      </p>
                    )}
                  </section>

                  {canManage && (
                    <section className="mt-6 border-t border-white/10 pt-5">
                      <h3 className="font-semibold">{t.reports}</h3>

                      {reports.filter((report) => !report.resolved_at).length ? (
                        <ul className="mt-3 space-y-2">
                          {reports
                            .filter((report) => !report.resolved_at)
                            .map((report) => (
                              <li
                                key={report.id}
                                className="rounded-xl border border-amber-300/10 bg-amber-400/[0.04] p-3"
                              >
                                <p className="text-sm">{report.reason}</p>

                                <div className="mt-2 flex items-center justify-between gap-3">
                                  <time
                                    className="text-xs text-slate-500"
                                    dateTime={report.created_at}
                                  >
                                    {new Intl.DateTimeFormat(
                                      language === "fr"
                                        ? "fr-FR"
                                        : language === "ar"
                                          ? "ar"
                                          : "en",
                                      {
                                        dateStyle: "medium",
                                        timeStyle: "short",
                                      }
                                    ).format(new Date(report.created_at))}
                                  </time>

                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void reviewChatReport(report)
                                    }
                                    className="rounded-lg px-3 py-2 text-xs text-emerald-200 hover:bg-white/5 disabled:opacity-50"
                                  >
                                    {t.review}
                                  </button>
                                </div>
                              </li>
                            ))}
                        </ul>
                      ) : (
                        <p className="mt-3 text-sm text-slate-400">
                          {t.noReports}
                        </p>
                      )}
                    </section>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {canManage && !classes.length && !error && (
          <p className="mt-4 text-sm text-slate-400">
            {t.noClass}{" "}
            <Link href="/classes" className="text-violet-200 underline">
              {t.class}
            </Link>
          </p>
        )}

        {showForm && (
          <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 py-8">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="meeting-form-title"
              className="my-auto w-full max-w-xl rounded-2xl border border-white/10 bg-[#111a30] p-5 shadow-2xl sm:p-7"
            >
              <h2 id="meeting-form-title" className="text-xl font-bold">
                {t.create}
              </h2>

              <form onSubmit={schedule} className="mt-5 space-y-4">
                <label className="block text-sm">
                  {t.class}
                  <select
                    required
                    value={classId}
                    onChange={(event) => {
                      setClassId(event.target.value);
                                    }}
                    className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-3"
                  >
                    {classes.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm">
                  {t.name}
                  <input
                    required
                    maxLength={160}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-3"
                  />
                </label>

                <label className="block text-sm">
                  {t.description}
                  <textarea
                    maxLength={5000}
                    rows={3}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-white/10 bg-[#080d1c] p-3"
                  />
                </label>

                <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="min-h-10 rounded-xl border border-white/10 px-4 text-sm"
                  >
                    {t.cancel}
                  </button>

                  <button
                    type="submit"
                    disabled={busy || !classes.length}
                    className="min-h-10 rounded-xl bg-violet-500 px-4 text-sm font-semibold disabled:opacity-50"
                  >
                    {busy ? t.loading : t.save}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
