
"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase, supabaseProjectUrl, supabasePublishableApiKey } from "@/lib/supabase";
import { useLanguage } from "@/lib/i18n";

const BUCKET = "course-files";
const MAX_FILE_SIZE_BYTES = 40 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(["pdf", "ppt", "pptx"]);
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);
const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

type UserRole = "student" | "teacher";
type Classroom = { id: string; name: string };
type Course = {
  id: string;
  title: string;
  subject: string;
  description: string | null;
  class_id: string;
  teacher_id: string;
  file_path: string | null;
  created_at: string;
};
type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string; retryable: boolean }
  | { status: "empty" }
  | { status: "ready" };
type Notice = { kind: "success" | "error" | "warning"; text: string };

const copy = {
  fr: {
    back: "Tableau de bord",
    backToCourses: "Retour aux cours",
    eyebrow: "PULSE · COURS",
    title: "Mes cours",
    createDescription: "Ajoutez un cours et partagez éventuellement un support avec une de vos classes.",
    noClasses: "Créez d’abord une classe pour pouvoir lui ajouter un cours.",
    subtitle: "Retrouvez les cours et les informations pédagogiques de vos classes.",
    search: "Rechercher un cours",
    searchPlaceholder: "Titre, matière ou description…",
    allSubjects: "Toutes les matières",
    allClasses: "Toutes les classes",
    loading: "Chargement des cours…",
    empty: "Aucun cours n’est disponible pour le moment.",
    noMatches: "Aucun cours ne correspond à votre recherche.",
    error: "Impossible de charger les cours.",
    authError: "Impossible de vérifier votre session.",
    forbidden: "Cet espace est réservé aux élèves et aux enseignants.",
    retry: "Réessayer",
    add: "Créer un cours",
    edit: "Modifier",
    remove: "Supprimer",
    supportAttached: "Support pédagogique joint",
    class: "Classe",
    subject: "Matière",
    titleField: "Titre du cours",
    description: "Description",
    descriptionOptional: "Description (facultative)",
    selectClass: "Choisir une classe",
    file: "Support PDF ou PowerPoint",
    fileHelp: "Formats acceptés : PDF, PPT et PPTX. Taille maximale : 40 MiB. Le fichier sera disponible dans Mes ressources.",
    replaceFile: "Remplacer le fichier (facultatif)",
    currentFile: "Fichier actuel",
    noFile: "Aucun fichier joint",
    upload: "Télécharger le fichier",
    save: "Enregistrer le cours",
    create: "Créer le cours",
    cancel: "Annuler",
    saving: "Enregistrement…",
    required: "Le titre, la matière et la classe sont obligatoires.",
    invalidFile: "Choisissez un fichier PDF, PPT ou PPTX de 40 MiB maximum.",
    created: "Le cours a été créé.",
    updated: "Le cours a été modifié.",
    deleted: "Le cours a été supprimé.",
    uploadFailed: "Le fichier n’a pas pu être envoyé. Le cours et son éventuel fichier précédent n’ont pas été modifiés.",
    replaceOnMove: "Joignez un nouveau fichier avant de déplacer ce cours vers une autre classe.",
    cleanupFailed: "Le cours a été enregistré, mais un ancien fichier n’a pas pu être nettoyé. Demandez à un administrateur de vérifier le stockage.",
    cleanupNewFailed: "L’enregistrement a échoué et le nouveau fichier n’a pas pu être nettoyé. Demandez à un administrateur de vérifier le stockage.",
    createError: "Le cours n’a pas pu être créé. Vérifiez vos autorisations et réessayez.",
    updateError: "Le cours n’a pas pu être modifié. Vérifiez vos autorisations et réessayez.",
    deleteError: "Le cours n’a pas pu être supprimé. Vérifiez vos autorisations et réessayez.",
    confirmDelete: "Supprimer ce cours ? Cette action ne peut pas être annulée.",
    confirm: "Confirmer la suppression",
    courseCount: "cours",
    filePolicyNote: "Les fichiers pédagogiques sont consultables dans la section Mes ressources.",
    saveUncertain: "La réponse est incertaine. Actualisez la liste avant de réessayer et vérifiez le cours et son fichier.",
    uploading: "Envoi du fichier…",
    uploadProgress: "Progression de l’envoi",
    savingDetails: "Enregistrement du cours…",
  },
  en: {
    back: "Dashboard",
    backToCourses: "Back to courses",
    eyebrow: "PULSE · COURSES",
    title: "My courses",
    createDescription: "Add a course and optionally share learning material with one of your classes.",
    noClasses: "Create a class first so you can add a course to it.",
    subtitle: "Find courses and learning information shared with your classes.",
    search: "Search courses",
    searchPlaceholder: "Title, subject, or description…",
    allSubjects: "All subjects",
    allClasses: "All classes",
    loading: "Loading courses…",
    empty: "No courses are available yet.",
    noMatches: "No courses match your search.",
    error: "Could not load courses.",
    authError: "Your session could not be verified.",
    forbidden: "This space is for students and teachers.",
    retry: "Try again",
    add: "Create course",
    edit: "Edit",
    remove: "Delete",
    supportAttached: "Learning material attached",
    class: "Class",
    subject: "Subject",
    titleField: "Course title",
    description: "Description",
    descriptionOptional: "Description (optional)",
    selectClass: "Choose a class",
    file: "PDF or PowerPoint material",
    fileHelp: "Accepted formats: PDF, PPT, and PPTX. Maximum size: 40 MiB. The file will be available in My resources.",
    replaceFile: "Replace file (optional)",
    currentFile: "Current file",
    noFile: "No file attached",
    upload: "Download file",
    save: "Save course",
    create: "Create course",
    cancel: "Cancel",
    saving: "Saving…",
    required: "Title, subject, and class are required.",
    invalidFile: "Choose a PDF, PPT, or PPTX file up to 40 MiB.",
    created: "Course created.",
    updated: "Course updated.",
    deleted: "Course deleted.",
    uploadFailed: "The file could not be uploaded. The course and any previous file were left unchanged.",
    replaceOnMove: "Attach a replacement file before moving this course to another class.",
    cleanupFailed: "The course was saved, but an old file could not be removed. Ask an administrator to check Storage.",
    cleanupNewFailed: "The save failed and the new file could not be removed. Ask an administrator to check Storage.",
    createError: "Could not create the course. Check your permissions and try again.",
    updateError: "Could not update the course. Check your permissions and try again.",
    deleteError: "Could not delete the course. Check your permissions and try again.",
    confirmDelete: "Delete this course? This action cannot be undone.",
    confirm: "Confirm delete",
    courseCount: "courses",
    filePolicyNote: "Learning files can be opened in the My resources section.",
    saveUncertain: "The response is uncertain. Refresh the list before trying again and check the course and its file.",
    uploading: "Uploading file…",
    uploadProgress: "Upload progress",
    savingDetails: "Saving course details…",
  },
  ar: {
    back: "لوحة التحكم",
    backToCourses: "العودة إلى الدروس",
    eyebrow: "PULSE · الدروس",
    title: "دروسي",
    createDescription: "أضف درسًا ويمكنك إرفاق ملف تعليمي مع أحد أقسامك.",
    noClasses: "أنشئ قسمًا أولًا حتى تتمكن من إضافة درس إليه.",
    subtitle: "اعثر على الدروس والمعلومات التعليمية الخاصة بأقسامك.",
    search: "البحث في الدروس",
    searchPlaceholder: "العنوان أو المادة أو الوصف…",
    allSubjects: "جميع المواد",
    allClasses: "جميع الأقسام",
    loading: "جارٍ تحميل الدروس…",
    empty: "لا توجد دروس متاحة حاليًا.",
    noMatches: "لا توجد دروس تطابق بحثك.",
    error: "تعذّر تحميل الدروس.",
    authError: "تعذّر التحقق من جلستك.",
    forbidden: "هذه الصفحة متاحة للتلاميذ والأساتذة.",
    retry: "إعادة المحاولة",
    add: "إنشاء درس",
    edit: "تعديل",
    remove: "حذف",
    supportAttached: "ملف تعليمي مرفق",
    class: "القسم",
    subject: "المادة",
    titleField: "عنوان الدرس",
    description: "الوصف",
    descriptionOptional: "الوصف (اختياري)",
    selectClass: "اختر قسمًا",
    file: "ملف PDF أو PowerPoint",
    fileHelp: "الصيغ المقبولة: PDF وPPT وPPTX. الحجم الأقصى: 40 MiB. سيكون الملف متاحًا في مواردي التعليمية.",
    replaceFile: "استبدال الملف (اختياري)",
    currentFile: "الملف الحالي",
    noFile: "لا يوجد ملف مرفق",
    upload: "تنزيل الملف",
    save: "حفظ الدرس",
    create: "إنشاء الدرس",
    cancel: "إلغاء",
    saving: "جارٍ الحفظ…",
    required: "عنوان الدرس والمادة والقسم حقول مطلوبة.",
    invalidFile: "اختر ملف PDF أو PPT أو PPTX لا يتجاوز 40 MiB.",
    created: "تم إنشاء الدرس.",
    updated: "تم تعديل الدرس.",
    deleted: "تم حذف الدرس.",
    uploadFailed: "تعذّر رفع الملف. لم يتم تعديل الدرس أو أي ملف سابق.",
    replaceOnMove: "أرفق ملفًا جديدًا قبل نقل هذا الدرس إلى قسم آخر.",
    cleanupFailed: "تم حفظ الدرس، لكن تعذّر حذف ملف قديم. اطلب من المسؤول التحقق من التخزين.",
    cleanupNewFailed: "تعذّر الحفظ ولم يتم حذف الملف الجديد. اطلب من المسؤول التحقق من التخزين.",
    createError: "تعذّر إنشاء الدرس. تحقق من الصلاحيات ثم أعد المحاولة.",
    updateError: "تعذّر تعديل الدرس. تحقق من الصلاحيات ثم أعد المحاولة.",
    deleteError: "تعذّر حذف الدرس. تحقق من الصلاحيات ثم أعد المحاولة.",
    confirmDelete: "هل تريد حذف هذا الدرس؟ لا يمكن التراجع عن هذا الإجراء.",
    confirm: "تأكيد الحذف",
    courseCount: "دروس",
    filePolicyNote: "يمكن فتح الملفات التعليمية من قسم مواردي التعليمية.",
    saveUncertain: "النتيجة غير مؤكدة. حدّث القائمة قبل إعادة المحاولة وتحقق من الدرس وملفه.",
    uploading: "جارٍ رفع الملف…",
    uploadProgress: "تقدم الرفع",
    savingDetails: "جارٍ حفظ معلومات الدرس…",
  },
} as const;

function fileExtension(fileName: string) {
  return fileName.split(".").pop()?.toLowerCase() ?? "";
}

function displayFileName(filePath: string) {
  const name = filePath.slice(filePath.lastIndexOf("/") + 1);
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

function safeFileName(fileName: string) {
  const baseName = fileName.split(/[\\/]/).pop()?.normalize("NFC") ?? "resource";
  const clean = baseName
    .replace(/[^\p{L}\p{N}._()-]+/gu, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/^-+|-+$/g, "");
  return clean.slice(-120) || "resource";
}

function validFile(file: File) {
  const extension = fileExtension(file.name);
  const expectedMimeType = MIME_BY_EXTENSION[extension];

  return ALLOWED_EXTENSIONS.has(extension)
    && (!file.type || (ALLOWED_MIME_TYPES.has(file.type) && file.type === expectedMimeType))
    && file.size <= MAX_FILE_SIZE_BYTES;
}

async function uploadCourseFile(
  path: string,
  file: File,
  onProgress: (percent: number) => void
) {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError || !session?.access_token) {
    throw new Error("An authenticated session is required to upload course files");
  }

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const encodedPath = path.split("/").map(encodeURIComponent).join("/");
    const url = `${supabaseProjectUrl.replace(/\/$/, "")}/storage/v1/object/${encodeURIComponent(BUCKET)}/${encodedPath}`;
    const contentType = MIME_BY_EXTENSION[fileExtension(file.name)];

    xhr.open("POST", url);
    xhr.setRequestHeader("apikey", supabasePublishableApiKey);
    xhr.setRequestHeader("Authorization", `Bearer ${session.access_token}`);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.setRequestHeader("Cache-Control", "max-age=60");
    xhr.setRequestHeader("x-upsert", "false");

    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    });

    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error("Storage rejected the file upload"));
      }
    });

    xhr.addEventListener("error", () => {
      reject(new Error("The file upload could not reach Storage"));
    });

    xhr.addEventListener("abort", () => {
      reject(new Error("The file upload was interrupted"));
    });

    xhr.send(file.slice(0, file.size, contentType));
  });
}

function newStoragePath(classId: string, courseId: string, file: File) {
  return `${classId}/${courseId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
}

async function removeStorageObject(path: string) {
  try {
    const { error } = await supabase.storage.from(BUCKET).remove([path]);
    return !error;
  } catch {
    return false;
  }
}

export default function CoursesClient({ view = "list" }: { view?: "list" | "create" }) {
  const router = useRouter();
  const { language } = useLanguage();
  const t = copy[language];
  const formRef = useRef<HTMLFormElement>(null);

  const [role, setRole] = useState<UserRole | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loadState, setLoadState] = useState<LoadState>({ status: "loading" });
  const [notice, setNotice] = useState<Notice | null>(null);
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [formOpen, setFormOpen] = useState(view === "create");
  const [editing, setEditing] = useState<Course | null>(null);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [classId, setClassId] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [busyCourseId, setBusyCourseId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<"delete" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Course | null>(null);

  const loadCourses = useCallback(async () => {
    setLoadState({ status: "loading" });
    setNotice(null);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) {
        setLoadState({ status: "error", message: t.authError, retryable: true });
        return;
      }

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profileError || !profile || (profile.role !== "student" && profile.role !== "teacher")) {
        setLoadState({
          status: "error",
          message: profileError ? t.error : t.forbidden,
          retryable: Boolean(profileError),
        });
        return;
      }

      if (view === "create" && profile.role !== "teacher") {
        router.replace("/courses");
        return;
      }

      setUserId(user.id);
      setRole(profile.role);

      let memberships: string[] = [];
      const classQuery = supabase.from("classes").select("id, name");

      if (profile.role === "teacher") {
        const { data, error } = await classQuery
          .eq("teacher_id", user.id)
          .order("name");

        if (error) {
          setLoadState({ status: "error", message: t.error, retryable: true });
          return;
        }

        setClasses(data ?? []);
        memberships = (data ?? []).map((item) => item.id);
      } else {
        const { data, error } = await supabase
          .from("class_members")
          .select("class_id")
          .eq("student_id", user.id);

        if (error) {
          setLoadState({ status: "error", message: t.error, retryable: true });
          return;
        }

        memberships = (data ?? []).map((item) => item.class_id);

        if (memberships.length === 0) {
          setClasses([]);
          setCourses([]);
          setLoadState({ status: "empty" });
          return;
        }

        const { data: classData, error: classError } = await supabase
          .from("classes")
          .select("id, name")
          .in("id", memberships)
          .order("name");

        if (classError) {
          setLoadState({ status: "error", message: t.error, retryable: true });
          return;
        }

        setClasses(classData ?? []);
      }

      if (memberships.length === 0) {
        setCourses([]);
        setLoadState({ status: "empty" });
        return;
      }

      const { data: courseData, error: courseError } = await supabase
        .from("courses")
        .select("id, title, subject, description, class_id, teacher_id, file_path, created_at")
        .in("class_id", memberships)
        .order("created_at", { ascending: false });

      if (courseError) {
        setLoadState({ status: "error", message: t.error, retryable: true });
        return;
      }

      const nextCourses = (courseData ?? []) as Course[];
      setCourses(nextCourses);
      setLoadState(nextCourses.length ? { status: "ready" } : { status: "empty" });
    } catch {
      setLoadState({ status: "error", message: t.error, retryable: true });
    }
  }, [router, t.authError, t.error, t.forbidden, view]);

  useEffect(() => {
    const task = window.setTimeout(() => {
      void loadCourses();
    }, 0);

    return () => window.clearTimeout(task);
  }, [loadCourses]);

  useEffect(() => {
    if (view !== "list") return;

    try {
      if (window.sessionStorage.getItem("pulse-course-created") === "1") {
        window.sessionStorage.removeItem("pulse-course-created");

        const task = window.setTimeout(() => {
          setNotice({ kind: "success", text: t.created });
        }, 0);

        return () => window.clearTimeout(task);
      }
    } catch {
      // A success notice is best-effort if the browser blocks session storage.
    }

    return undefined;
  }, [t.created, view]);

  const subjects = useMemo(
    () => [...new Set(courses.map((course) => course.subject.trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, language)),
    [courses, language],
  );

  const filteredCourses = useMemo(() => {
    const query = search.trim().toLocaleLowerCase(language);

    return courses.filter((course) => {
      if (classFilter && course.class_id !== classFilter) return false;
      if (subjectFilter && course.subject !== subjectFilter) return false;
      if (!query) return true;

      const className = classes.find((item) => item.id === course.class_id)?.name ?? "";

      return [course.title, course.subject, course.description ?? "", className]
        .some((value) => value.toLocaleLowerCase(language).includes(query));
    });
  }, [classes, classFilter, courses, language, search, subjectFilter]);

  function openCreateForm() {
    setEditing(null);
    setTitle("");
    setSubject("");
    setDescription("");
    setClassId("");
    setSelectedFile(null);
    setFormOpen(false);
    router.push("/courses/new");
  }

  function openEditForm(course: Course) {
    setEditing(course);
    setTitle(course.title);
    setSubject(course.subject);
    setDescription(course.description ?? "");
    setClassId(course.class_id);
    setSelectedFile(null);
    setNotice(null);
    setFormOpen(true);
  }

  function closeForm() {
    if (view === "create") {
      setFormOpen(false);
      setEditing(null);
      router.replace("/courses");
      return;
    }

    setFormOpen(false);
    setEditing(null);
    setSelectedFile(null);
    formRef.current?.reset();
  }

  async function saveCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!userId || role !== "teacher" || saving) return;

    const cleanTitle = title.trim();
    const cleanSubject = subject.trim();

    if (!cleanTitle || !cleanSubject || !classId) {
      setNotice({ kind: "error", text: t.required });
      return;
    }

    if (selectedFile && !validFile(selectedFile)) {
      setNotice({ kind: "error", text: t.invalidFile });
      return;
    }

    if (editing?.file_path && editing.class_id !== classId && !selectedFile) {
      setNotice({ kind: "error", text: t.replaceOnMove });
      return;
    }

    setSaving(true);
    setUploadProgress(selectedFile ? 0 : null);
    setNotice(null);

    const courseId = editing?.id ?? crypto.randomUUID();
    const isReplacingFile = Boolean(editing && selectedFile);

    let newPath: string | null = null;
    let dbWriteAttempted = false;
    let committed = false;
    let completionNotice: Notice | null = null;

    async function uploadNewFile(path: string) {
      if (!selectedFile) return true;

      try {
        await uploadCourseFile(path, selectedFile, setUploadProgress);
        return true;
      } catch {
        const cleanupFailed = !(await removeStorageObject(path));

        setNotice({
          kind: "error",
          text: cleanupFailed ? t.cleanupNewFailed : t.uploadFailed,
        });

        return false;
      }
    }

    try {
      if (!editing) {
        if (selectedFile) {
          newPath = newStoragePath(classId, courseId, selectedFile);

          if (!(await uploadNewFile(newPath))) return;

          setUploadProgress(null);
        }

        dbWriteAttempted = true;

        const { error: insertError } = await supabase.from("courses").insert({
          id: courseId,
          title: cleanTitle,
          subject: cleanSubject,
          description: description.trim() || null,
          class_id: classId,
          teacher_id: userId,
          file_path: newPath,
        });

        if (insertError) {
          const cleanupFailed = newPath ? !(await removeStorageObject(newPath)) : false;

          setNotice({
            kind: "error",
            text: cleanupFailed ? t.cleanupNewFailed : t.createError,
          });

          return;
        }

        committed = true;
      } else {
        if (isReplacingFile && selectedFile) {
          newPath = newStoragePath(classId, courseId, selectedFile);

          if (!(await uploadNewFile(newPath))) return;

          setUploadProgress(null);
        }

        const update = {
          title: cleanTitle,
          subject: cleanSubject,
          description: description.trim() || null,
          class_id: classId,
          ...(newPath ? { file_path: newPath } : {}),
        };

        dbWriteAttempted = true;

        const { data, error: updateError } = await supabase
          .from("courses")
          .update(update)
          .eq("id", editing.id)
          .eq("teacher_id", userId)
          .select("id")
          .single();

        if (updateError || !data) {
          const cleanupFailed = newPath ? !(await removeStorageObject(newPath)) : false;

          setNotice({
            kind: "error",
            text: cleanupFailed ? t.cleanupNewFailed : t.updateError,
          });

          return;
        }

        committed = true;

        if (newPath && editing.file_path) {
          if (!(await removeStorageObject(editing.file_path))) {
            completionNotice = { kind: "warning", text: t.cleanupFailed };
          }
        }
      }

      if (view === "create") {
        try {
          window.sessionStorage.setItem("pulse-course-created", "1");
        } catch {
          // Best-effort success notice.
        }

        closeForm();
      } else {
        closeForm();
        await loadCourses();

        setNotice(
          completionNotice ?? {
            kind: "success",
            text: editing ? t.updated : t.created,
          }
        );
      }
    } catch {
      let cleanupFailed = false;

      if (newPath && !dbWriteAttempted) {
        cleanupFailed = !(await removeStorageObject(newPath));
      }

      if (committed) {
        setNotice({ kind: "warning", text: t.cleanupFailed });
      } else if (dbWriteAttempted) {
        await loadCourses();
        setNotice({ kind: "warning", text: t.saveUncertain });
      } else {
        setNotice({
          kind: "error",
          text: cleanupFailed
            ? t.cleanupNewFailed
            : editing
              ? t.updateError
              : t.createError,
        });
      }
    } finally {
      setSaving(false);
      setUploadProgress(null);
    }
  }

  async function deleteCourse(course: Course) {
    if (!userId || role !== "teacher" || busyCourseId) return;

    setBusyCourseId(course.id);
    setBusyAction("delete");
    setNotice(null);

    let databaseDeleted = false;

    try {
      const { data, error } = await supabase
        .from("courses")
        .delete()
        .eq("id", course.id)
        .eq("teacher_id", userId)
        .select("id")
        .single();

      if (error || !data) {
        setNotice({ kind: "error", text: t.deleteError });
        return;
      }

      databaseDeleted = true;
      setDeleteTarget(null);

      if (course.file_path) {
        if (!(await removeStorageObject(course.file_path))) {
          await loadCourses();
          setNotice({ kind: "warning", text: t.cleanupFailed });
          return;
        }
      }

      await loadCourses();
      setNotice({ kind: "success", text: t.deleted });
    } catch {
      setNotice(
        databaseDeleted
          ? { kind: "warning", text: t.cleanupFailed }
          : { kind: "error", text: t.deleteError }
      );
    } finally {
      setBusyCourseId(null);
      setBusyAction(null);
    }
  }

  const messageText = notice?.text ?? "";

  return (
    <main className="min-h-screen bg-[#080d1c] px-4 py-8 text-white sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <Link
          href={view === "create" ? "/courses" : "/dashboard"}
          className="text-sm font-medium text-violet-300 transition hover:text-white"
        >
          ← {view === "create" ? t.backToCourses : t.back}
        </Link>

        <header className="mt-8 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-violet-300">
              {t.eyebrow}
            </p>

            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              {view === "create" ? t.create : t.title}
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
              {view === "create" ? t.createDescription : t.subtitle}
            </p>
          </div>

          {view === "list" && role === "teacher" && loadState.status !== "loading" && classes.length > 0 && (
            <button
              type="button"
              onClick={openCreateForm}
              className="min-h-11 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold transition hover:bg-violet-500"
            >
              ＋ {t.add}
            </button>
          )}
        </header>

        {notice && (
          <div
            role={notice.kind === "error" ? "alert" : "status"}
            aria-live={notice.kind === "error" ? "assertive" : "polite"}
            className={`mt-6 rounded-xl border p-4 text-sm ${
              notice.kind === "error"
                ? "border-red-400/25 bg-red-400/5 text-red-100"
                : notice.kind === "warning"
                  ? "border-amber-400/25 bg-amber-400/5 text-amber-100"
                  : "border-emerald-400/25 bg-emerald-400/5 text-emerald-100"
            }`}
          >
            {messageText}
          </div>
        )}

        {(view === "create" || formOpen) && role === "teacher" && (
          <section
            className="mt-8 rounded-2xl border border-violet-400/20 bg-[#111a30] p-5 sm:p-7"
            aria-labelledby="course-form-title"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">
                  {t.eyebrow}
                </p>
                <h2 id="course-form-title" className="mt-2 text-xl font-semibold">
                  {editing ? t.edit : t.create}
                </h2>
              </div>

              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                className="min-h-11 rounded-lg px-3 text-sm text-slate-300 hover:bg-white/5 disabled:opacity-50"
              >
                {t.cancel}
              </button>
            </div>

            {saving && selectedFile && (
              <div
                role="status"
                aria-live="polite"
                className="mt-5 rounded-xl border border-violet-300/15 bg-violet-400/5 p-4"
              >
                <div className="flex items-center justify-between gap-3 text-sm text-violet-100">
                  <span>{uploadProgress === null ? t.savingDetails : t.uploading}</span>
                  {uploadProgress !== null && <span>{uploadProgress}%</span>}
                </div>

                {uploadProgress !== null && (
                  <progress
                    aria-label={t.uploadProgress}
                    max={100}
                    value={uploadProgress}
                    className="mt-3 h-2 w-full accent-violet-400"
                  />
                )}
              </div>
            )}

            {view === "create" && classes.length === 0 && loadState.status === "empty" && (
              <p className="mt-5 rounded-xl border border-amber-300/15 bg-amber-300/5 p-4 text-sm text-amber-100">
                {t.noClasses}
              </p>
            )}

            <form
              ref={formRef}
              onSubmit={saveCourse}
              className="mt-6 grid gap-5 md:grid-cols-2"
            >
              <div>
                <label htmlFor="course-title" className="mb-2 block text-sm font-medium">
                  {t.titleField}
                </label>
                <input
                  id="course-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={160}
                  required
                  disabled={saving}
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-4 py-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-500/20 disabled:opacity-50"
                />
              </div>

              <div>
                <label htmlFor="course-subject" className="mb-2 block text-sm font-medium">
                  {t.subject}
                </label>
                <input
                  id="course-subject"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  maxLength={100}
                  required
                  disabled={saving}
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-4 py-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-500/20 disabled:opacity-50"
                />
              </div>

              <div>
                <label htmlFor="course-class" className="mb-2 block text-sm font-medium">
                  {t.class}
                </label>
                <select
                  id="course-class"
                  value={classId}
                  onChange={(event) => setClassId(event.target.value)}
                  required
                  disabled={saving}
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-4 py-3 text-sm outline-none focus:border-violet-400 disabled:opacity-50"
                >
                  <option value="">{t.selectClass}</option>
                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="course-file" className="mb-2 block text-sm font-medium">
                  {editing ? t.replaceFile : t.file}
                </label>
                <input
                  id="course-file"
                  type="file"
                  accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  aria-describedby="course-file-help"
                  onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
                  disabled={saving}
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] p-2 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-violet-500/15 file:px-3 file:py-2 file:text-sm file:font-medium file:text-violet-100 disabled:opacity-50"
                />

                <p id="course-file-help" className="mt-2 text-xs leading-5 text-slate-400">
                  {t.fileHelp}
                </p>

                {editing?.file_path && (
                  <p className="mt-1 break-all text-xs text-violet-200">
                    {t.currentFile}: {displayFileName(editing.file_path)}
                  </p>
                )}
              </div>

              <div className="md:col-span-2">
                <label htmlFor="course-description" className="mb-2 block text-sm font-medium">
                  {t.descriptionOptional}
                </label>
                <textarea
                  id="course-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={4}
                  maxLength={5000}
                  disabled={saving}
                  className="w-full resize-y rounded-xl border border-white/10 bg-[#080d1c] px-4 py-3 text-sm leading-6 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-500/20 disabled:opacity-50"
                />
              </div>

              <div className="flex flex-wrap gap-3 md:col-span-2">
                <button
                  type="submit"
                  disabled={saving || classes.length === 0}
                  className="min-h-11 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? t.saving : editing ? t.save : t.create}
                </button>

                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="min-h-11 rounded-xl border border-white/10 px-5 py-3 text-sm font-semibold text-slate-300 transition hover:bg-white/5 disabled:opacity-50"
                >
                  {t.cancel}
                </button>
              </div>
            </form>
          </section>
        )}

        {view === "create" && loadState.status === "loading" && (
          <div
            role="status"
            aria-live="polite"
            className="mt-8 rounded-2xl border border-white/10 bg-[#111a30] p-10 text-center text-sm text-slate-300"
          >
            {t.loading}
          </div>
        )}

        {view === "create" && loadState.status === "error" && (
          <div role="alert" className="mt-8 rounded-2xl border border-red-400/20 bg-red-400/5 p-6">
            <p className="text-sm text-red-100">{loadState.message}</p>
            {loadState.retryable && (
              <button
                type="button"
                onClick={() => void loadCourses()}
                className="mt-4 min-h-11 rounded-xl border border-red-300/25 px-4 text-sm font-semibold text-red-100 hover:bg-red-400/10"
              >
                {t.retry}
              </button>
            )}
          </div>
        )}

        {view === "list" && loadState.status === "ready" && (
          <section
            className="mt-8 rounded-2xl border border-white/10 bg-[#111a30] p-4 sm:p-5"
            aria-label={t.search}
          >
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label htmlFor="course-search" className="mb-2 block text-sm font-medium">
                  {t.search}
                </label>
                <input
                  id="course-search"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-4 py-3 text-sm outline-none focus:border-violet-400"
                />
              </div>

              <div>
                <label htmlFor="subject-filter" className="mb-2 block text-sm font-medium">
                  {t.subject}
                </label>
                <select
                  id="subject-filter"
                  value={subjectFilter}
                  onChange={(event) => setSubjectFilter(event.target.value)}
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-4 py-3 text-sm outline-none focus:border-violet-400"
                >
                  <option value="">{t.allSubjects}</option>
                  {subjects.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="class-filter" className="mb-2 block text-sm font-medium">
                  {t.class}
                </label>
                <select
                  id="class-filter"
                  value={classFilter}
                  onChange={(event) => setClassFilter(event.target.value)}
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-[#080d1c] px-4 py-3 text-sm outline-none focus:border-violet-400"
                >
                  <option value="">{t.allClasses}</option>
                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-500">
              {filteredCourses.length} {t.courseCount}
            </p>
          </section>
        )}

        {view === "list" && (
          loadState.status === "loading" ? (
            <div
              role="status"
              aria-live="polite"
              className="mt-8 rounded-2xl border border-white/10 bg-[#111a30] p-10 text-center text-sm text-slate-300"
            >
              <span
                className="mx-auto mb-3 block h-6 w-6 animate-spin rounded-full border-2 border-violet-300/30 border-t-violet-300"
                aria-hidden="true"
              />
              {t.loading}
            </div>
          ) : loadState.status === "error" ? (
            <div role="alert" className="mt-8 rounded-2xl border border-red-400/20 bg-red-400/5 p-6">
              <p className="text-sm text-red-100">{loadState.message}</p>
              {loadState.retryable && (
                <button
                  type="button"
                  onClick={() => void loadCourses()}
                  className="mt-4 min-h-11 rounded-xl border border-red-300/25 px-4 text-sm font-semibold text-red-100 hover:bg-red-400/10"
                >
                  {t.retry}
                </button>
              )}
            </div>
          ) : loadState.status === "empty" ? (
            <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center">
              <div
                aria-hidden="true"
                className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-violet-500/10 text-2xl text-violet-200"
              >
                ▤
              </div>
              <p className="mt-4 text-sm text-slate-300">{t.empty}</p>
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center text-sm text-slate-400">
              {t.noMatches}
            </div>
          ) : (
            <section className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-label={t.title}>
              {filteredCourses.map((course) => {
                const className = classes.find((item) => item.id === course.class_id)?.name ?? "";
                const isBusy = busyCourseId === course.id;

                return (
                  <article
                    key={course.id}
                    className="flex min-w-0 flex-col rounded-2xl border border-white/10 bg-[#111a30] p-5 transition hover:border-violet-400/35"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="rounded-full border border-violet-300/20 bg-violet-400/10 px-3 py-1 text-xs font-medium text-violet-100">
                        {course.subject}
                      </span>

                      {role === "teacher" && (
                        <span className="text-xs text-slate-500">{className}</span>
                      )}
                    </div>

                    <h2 className="mt-4 break-words text-lg font-semibold leading-7">
                      {course.title}
                    </h2>

                    {role === "student" && (
                      <p className="mt-2 text-xs text-slate-400">{className}</p>
                    )}

                    {course.description && (
                      <p className="mt-3 line-clamp-4 whitespace-pre-wrap text-sm leading-6 text-slate-400">
                        {course.description}
                      </p>
                    )}

                    {course.file_path && (
                      <div className="mt-4 flex items-center gap-2 rounded-xl border border-violet-300/15 bg-violet-400/5 px-3 py-2 text-xs text-violet-200">
                        <span aria-hidden="true">📎</span>
                        <span>{t.supportAttached}</span>
                      </div>
                    )}

                    {role === "teacher" && (
                      <div className="mt-auto flex flex-wrap gap-2 pt-5">
                        <button
                          type="button"
                          onClick={() => openEditForm(course)}
                          disabled={Boolean(busyCourseId)}
                          className="min-h-10 flex-1 rounded-lg border border-white/10 px-3 text-sm text-slate-200 hover:bg-white/5 disabled:opacity-50"
                        >
                          {t.edit}
                        </button>

                        {deleteTarget?.id === course.id ? (
                          <div className="w-full rounded-xl border border-red-400/20 bg-red-400/5 p-3">
                            <p className="text-xs leading-5 text-red-100">
                              {t.confirmDelete}
                            </p>

                            <div className="mt-2 flex gap-2">
                              <button
                                type="button"
                                onClick={() => void deleteCourse(course)}
                                disabled={Boolean(busyCourseId)}
                                className="min-h-10 flex-1 rounded-lg bg-red-500/80 px-3 text-sm font-semibold hover:bg-red-500 disabled:opacity-50"
                              >
                                {isBusy && busyAction === "delete" ? t.saving : t.confirm}
                              </button>

                              <button
                                type="button"
                                onClick={() => setDeleteTarget(null)}
                                className="min-h-10 rounded-lg border border-white/10 px-3 text-sm"
                              >
                                {t.cancel}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(course)}
                            disabled={Boolean(busyCourseId)}
                            className="min-h-10 flex-1 rounded-lg border border-red-400/15 px-3 text-sm text-red-200 hover:bg-red-400/5 disabled:opacity-50"
                          >
                            {t.remove}
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          )
        )}

        {view === "list" && (
          <p className="mt-10 text-center text-xs text-slate-600">
            {t.filePolicyNote}
          </p>
        )}
      </div>
    </main>
  );
}
