
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";

type ClassItem = {
  id: string;
  name: string;
  class_code?: string | null;
  created_at: string;
};

type RosterStudent = {
  first_name: string;
  last_name: string;
  joined_at: string;
};

type Classmate = {
  first_name: string;
  last_name: string;
};

type RosterStatus = "hidden" | "loading" | "error" | "empty" | "ready";

const copy = {
  fr: {
    back: "Retour aux classes",
    loading: "Chargement de la classe…",
    error: "Impossible de charger cette classe.",
    retry: "Réessayer",
    missing: "Classe introuvable ou accès refusé.",
    label: "ESPACE DE CLASSE",
    code: "Code de classe",
    codeLoading: "Chargement du code…",
    codeError: "Le code de classe n’a pas pu être chargé.",
    codeUnavailable: "Aucun code n’est disponible pour cette classe.",
    students: "Élèves",
    courses: "Cours et ressources",
    coursesText: "Consultez le catalogue de cours et de ressources.",
    courseAction: "Voir les cours",
  },
  en: {
    back: "Back to classes",
    loading: "Loading class…",
    error: "Could not load this class.",
    retry: "Try again",
    missing: "Class not found or access denied.",
    label: "CLASS SPACE",
    code: "Class code",
    codeLoading: "Loading class code…",
    codeError: "The class code could not be loaded.",
    codeUnavailable: "No code is available for this class.",
    students: "Students",
    courses: "Courses and resources",
    coursesText: "Browse the course and resource library.",
    courseAction: "Browse courses",
  },
  ar: {
    back: "العودة إلى الأقسام",
    loading: "جارٍ تحميل القسم…",
    error: "تعذّر تحميل هذا القسم.",
    retry: "إعادة المحاولة",
    missing: "القسم غير موجود أو لا تملك صلاحية الوصول إليه.",
    label: "فضاء القسم",
    code: "رمز القسم",
    codeLoading: "جارٍ تحميل رمز القسم…",
    codeError: "تعذّر تحميل رمز القسم.",
    codeUnavailable: "لا يتوفر رمز لهذا القسم.",
    students: "التلاميذ",
    courses: "الدروس والموارد",
    coursesText: "تصفّح قائمة الدروس والموارد.",
    courseAction: "تصفّح الدروس",
  },
};

const rosterCopy: Record<
  Language,
  {
    classmates: string;
    count: string;
    classmateCount: string;
    joined: string;
    loading: string;
    classmatesLoading: string;
    error: string;
    classmatesError: string;
    empty: string;
    classmatesEmpty: string;
    restricted: string;
  }
> = {
  fr: {
    classmates: "Mes camarades",
    count: "élèves inscrits",
    classmateCount: "camarades",
    joined: "Inscrit le",
    loading: "Chargement de la liste…",
    classmatesLoading: "Chargement de vos camarades…",
    error: "La liste des élèves n’a pas pu être chargée.",
    classmatesError: "La liste de vos camarades n’a pas pu être chargée.",
    empty: "Aucun élève n’a encore rejoint cette classe.",
    classmatesEmpty: "Aucun autre élève n’est encore inscrit dans cette classe.",
    restricted: "La liste des élèves est réservée à l’enseignant de la classe.",
  },
  en: {
    classmates: "My classmates",
    count: "students enrolled",
    classmateCount: "classmates",
    joined: "Joined",
    loading: "Loading roster…",
    classmatesLoading: "Loading your classmates…",
    error: "The student roster could not be loaded.",
    classmatesError: "Your classmates could not be loaded.",
    empty: "No students have joined this class yet.",
    classmatesEmpty: "No other students have joined this class yet.",
    restricted: "The student roster is available to this class’s teacher.",
  },
  ar: {
    classmates: "زملائي في القسم",
    count: "تلاميذ مسجلون",
    classmateCount: "زملاء",
    joined: "تاريخ الانضمام",
    loading: "جارٍ تحميل القائمة…",
    classmatesLoading: "جارٍ تحميل قائمة الزملاء…",
    error: "تعذّر تحميل قائمة التلاميذ.",
    classmatesError: "تعذّر تحميل قائمة زملائك.",
    empty: "لم ينضم أي تلميذ إلى هذا القسم بعد.",
    classmatesEmpty: "لم ينضم تلاميذ آخرون إلى هذا القسم بعد.",
    restricted: "قائمة التلاميذ متاحة لمعلم هذا القسم.",
  },
};

function formatJoinedAt(value: string, language: Language) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  const locale =
    language === "fr" ? "fr-FR" : language === "ar" ? "ar" : "en";

  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
  }).format(date);
}

function parseRosterRows(value: unknown): RosterStudent[] {
  if (!Array.isArray(value)) {
    throw new Error("Roster RPC returned an unexpected response");
  }

  return value.map((row: unknown) => {
    if (
      typeof row !== "object" ||
      row === null ||
      !("first_name" in row) ||
      typeof row.first_name !== "string" ||
      !("last_name" in row) ||
      typeof row.last_name !== "string" ||
      !("joined_at" in row) ||
      typeof row.joined_at !== "string"
    ) {
      throw new Error("Roster RPC returned an invalid row");
    }

    return {
      first_name: row.first_name,
      last_name: row.last_name,
      joined_at: row.joined_at,
    };
  });
}

function parseClassmateRows(value: unknown): Classmate[] {
  if (!Array.isArray(value)) {
    throw new Error("Classmates RPC returned an unexpected response");
  }

  return value.map((row: unknown) => {
    if (
      typeof row !== "object" ||
      row === null ||
      !("first_name" in row) ||
      typeof row.first_name !== "string" ||
      !("last_name" in row) ||
      typeof row.last_name !== "string"
    ) {
      throw new Error("Classmates RPC returned an invalid row");
    }

    return {
      first_name: row.first_name,
      last_name: row.last_name,
    };
  });
}

export default function ClassDetailsClient({ id }: { id: string }) {
  const router = useRouter();
  const { language } = useLanguage();

  const t = copy[language];
  const rosterText = rosterCopy[language];

  const [classItem, setClassItem] = useState<ClassItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [canSeeCode, setCanSeeCode] = useState(false);
  const [codeLoading, setCodeLoading] = useState(false);
  const [codeError, setCodeError] = useState(false);

  const [canViewRoster, setCanViewRoster] = useState(false);
  const [canViewClassmates, setCanViewClassmates] = useState(false);

  const [rosterStatus, setRosterStatus] =
    useState<RosterStatus>("hidden");

  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [classmates, setClassmates] = useState<Classmate[]>([]);

  const loadRoster = useCallback(async (classId: string) => {
    setRosterStatus("loading");
    setRoster([]);

    try {
      const { data, error: rosterError } = await supabase.rpc(
        "get_class_roster",
        { target_class_id: classId }
      );

      if (rosterError) {
        console.error("Roster RPC error:", {
          message: rosterError.message,
          code: rosterError.code,
          details: rosterError.details,
          hint: rosterError.hint,
        });
        throw rosterError;
      }

      const students = parseRosterRows(data ?? []);

      setRoster(students);
      setRosterStatus(students.length > 0 ? "ready" : "empty");
    } catch (err) {
      console.error("Could not load roster:", err);
      setRosterStatus("error");
    }
  }, []);

  const loadClassmates = useCallback(async (classId: string) => {
    setRosterStatus("loading");
    setClassmates([]);

    try {
      const { data, error: classmatesError } = await supabase.rpc(
        "get_classmates",
        { target_class_id: classId }
      );

      if (classmatesError) {
        console.error("Classmates RPC error:", {
          message: classmatesError.message,
          code: classmatesError.code,
          details: classmatesError.details,
          hint: classmatesError.hint,
        });
        throw classmatesError;
      }

      const rows = parseClassmateRows(data ?? []);

      setClassmates(rows);
      setRosterStatus(rows.length > 0 ? "ready" : "empty");
    } catch (err) {
      console.error("Could not load classmates:", err);
      setRosterStatus("error");
    }
  }, []);

  const loadClass = useCallback(async () => {
    setLoading(true);
    setError(false);
    setClassItem(null);

    setCanSeeCode(false);
    setCodeLoading(false);
    setCodeError(false);

    setCanViewRoster(false);
    setCanViewClassmates(false);

    setRosterStatus("hidden");
    setRoster([]);
    setClassmates([]);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) {
        console.error("Class auth error:", {
          message: authError.message,
          status: authError.status,
        });
        setError(true);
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
        .maybeSingle();

      if (profileError || !profile) {
        console.error("Class profile error:", {
          message: profileError?.message,
          code: profileError?.code,
          details: profileError?.details,
          hint: profileError?.hint,
          userId: user.id,
        });
        setError(true);
        return;
      }

      const isTeacherOrAdmin =
        profile.role === "teacher" || profile.role === "admin";

      const isStudent = profile.role === "student";

      setCanViewRoster(isTeacherOrAdmin);
      setCanViewClassmates(isStudent);
      setCanSeeCode(isTeacherOrAdmin);

      const { data, error: classError } = await supabase
        .from("classes")
        .select("id, name, created_at")
        .eq("id", id)
        .maybeSingle();

      if (classError || !data) {
        console.error("CLASS ERROR DETAILS:", {
          message: classError?.message ?? null,
          code: classError?.code ?? null,
          details: classError?.details ?? null,
          hint: classError?.hint ?? null,
          role: profile.role,
          userId: user.id,
          classId: id,
          rowReturned: Boolean(data),
        });
        setError(true);
        return;
      }

      setClassItem(data as ClassItem);

      if (isTeacherOrAdmin) {
        await loadRoster(id);
      } else if (isStudent) {
        await loadClassmates(id);
      }

      if (isTeacherOrAdmin) {
        setCodeLoading(true);

        try {
          const {
            data: codeRows,
            error: codeRpcError,
          } = await supabase.rpc("get_owned_class_codes");

          if (codeRpcError) {
            console.error("Class code RPC error:", {
              message: codeRpcError.message,
              code: codeRpcError.code,
              details: codeRpcError.details,
              hint: codeRpcError.hint,
            });
            throw codeRpcError;
          }

          const ownedCode = (codeRows ?? []).find(
            (row: { class_id: string; class_code: string }) =>
              row.class_id === id
          );

          if (ownedCode) {
            setClassItem({
              ...data,
              class_code: ownedCode.class_code,
            });
          }
        } catch {
          setCodeError(true);
        } finally {
          setCodeLoading(false);
        }
      }
    } catch (err) {
      console.error("Unexpected class loading error:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [id, router, loadRoster, loadClassmates]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadClass();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [loadClass]);

  return (
    <main className="min-h-screen bg-[#080d1c] px-4 py-8 text-white sm:px-6 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/classes"
          className="text-sm font-medium text-violet-300 hover:text-white"
        >
          ← {t.back}
        </Link>

        {loading ? (
          <p role="status" className="mt-10 text-slate-300">
            {t.loading}
          </p>
        ) : error || !classItem ? (
          <section
            className="mt-10 max-w-xl rounded-2xl border border-red-400/20 bg-red-400/5 p-6"
            role="alert"
          >
            <p className="text-slate-200">
              {error ? t.error : t.missing}
            </p>

            <button
              type="button"
              onClick={() => void loadClass()}
              className="mt-4 rounded-lg border border-white/15 px-4 py-2 text-sm hover:bg-white/5"
            >
              {t.retry}
            </button>
          </section>
        ) : (
          <>
            <header className="mt-8 rounded-3xl border border-violet-400/15 bg-gradient-to-br from-violet-950/70 via-[#17182e] to-[#111a30] p-6 sm:p-9">
              <p className="text-xs font-semibold tracking-[0.2em] text-violet-200">
                {t.label}
              </p>

              <h1 className="mt-3 break-words text-3xl font-bold sm:text-4xl">
                {classItem.name}
              </h1>

              {canSeeCode && classItem.class_code && (
                <div className="mt-6">
                  <p className="text-sm text-slate-400">{t.code}</p>
                  <p className="mt-1 font-mono text-xl tracking-widest text-violet-200">
                    {classItem.class_code}
                  </p>
                </div>
              )}

              {canSeeCode && codeLoading && (
                <p role="status" className="mt-6 text-sm text-slate-400">
                  {t.codeLoading}
                </p>
              )}

              {canSeeCode && codeError && (
                <p role="alert" className="mt-6 text-sm text-amber-200">
                  {t.codeError}
                  <button
                    type="button"
                    onClick={() => void loadClass()}
                    className="ms-2 underline"
                  >
                    {t.retry}
                  </button>
                </p>
              )}

              {canSeeCode &&
                !codeLoading &&
                !codeError &&
                !classItem.class_code && (
                  <p className="mt-6 text-sm text-slate-400">
                    {t.codeUnavailable}
                  </p>
                )}
            </header>

            <section
              className="mt-6 grid gap-4 md:grid-cols-3"
              aria-label={t.label}
            >
              <article
                className="rounded-2xl border border-white/10 bg-[#111a30] p-6 md:col-span-2"
                aria-labelledby="class-roster-title"
              >
                <header className="flex flex-wrap items-center justify-between gap-3">
                  <h2
                    id="class-roster-title"
                    className="text-lg font-semibold"
                  >
                    {canViewClassmates
                      ? rosterText.classmates
                      : t.students}
                  </h2>

                  {(canViewRoster || canViewClassmates) &&
                    (rosterStatus === "ready" ||
                      rosterStatus === "empty") && (
                      <span className="rounded-full border border-violet-300/20 bg-violet-400/10 px-3 py-1 text-xs font-medium text-violet-100">
                        {canViewClassmates
                          ? classmates.length
                          : roster.length}{" "}
                        {canViewClassmates
                          ? rosterText.classmateCount
                          : rosterText.count}
                      </span>
                    )}
                </header>

                {!canViewRoster && !canViewClassmates ? (
                  <p className="mt-3 text-sm leading-6 text-slate-400">
                    {rosterText.restricted}
                  </p>
                ) : rosterStatus === "loading" ? (
                  <p role="status" className="mt-5 text-sm text-slate-400">
                    {canViewClassmates
                      ? rosterText.classmatesLoading
                      : rosterText.loading}
                  </p>
                ) : rosterStatus === "error" ? (
                  <div
                    role="alert"
                    className="mt-5 rounded-xl border border-red-400/20 bg-red-400/5 p-4"
                  >
                    <p className="text-sm text-red-100">
                      {canViewClassmates
                        ? rosterText.classmatesError
                        : rosterText.error}
                    </p>

                    <button
                      type="button"
                      onClick={() =>
                        void (canViewClassmates
                          ? loadClassmates(id)
                          : loadRoster(id))
                      }
                      className="mt-3 min-h-10 rounded-lg border border-red-300/25 px-3 text-sm font-semibold text-red-100 hover:bg-red-400/10"
                    >
                      {t.retry}
                    </button>
                  </div>
                ) : rosterStatus === "empty" ? (
                  <p className="mt-5 rounded-xl border border-dashed border-white/10 bg-white/[0.03] p-5 text-sm leading-6 text-slate-400">
                    {canViewClassmates
                      ? rosterText.classmatesEmpty
                      : rosterText.empty}
                  </p>
                ) : (
                  <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                    {canViewClassmates
                      ? classmates.map((student, index) => (
                          <li
                            key={`${student.first_name}-${student.last_name}-${index}`}
                            className="rounded-xl border border-white/10 bg-[#080d1c]/70 p-4"
                          >
                            <p className="break-words font-medium text-slate-100">
                              {student.first_name} {student.last_name}
                            </p>
                          </li>
                        ))
                      : roster.map((student, index) => (
                          <li
                            key={`${student.joined_at}-${index}`}
                            className="rounded-xl border border-white/10 bg-[#080d1c]/70 p-4"
                          >
                            <p className="break-words font-medium text-slate-100">
                              {student.first_name} {student.last_name}
                            </p>

                            <p className="mt-2 text-xs text-slate-400">
                              {rosterText.joined}:{" "}
                              {formatJoinedAt(student.joined_at, language)}
                            </p>
                          </li>
                        ))}
                  </ul>
                )}
              </article>

              <Link
                href="/courses"
                className="rounded-2xl border border-violet-400/20 bg-[#111a30] p-6 transition hover:border-violet-300/50 hover:bg-violet-500/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"
              >
                <h2 className="text-lg font-semibold">{t.courses}</h2>

                <p className="mt-3 text-sm leading-6 text-slate-400">
                  {t.coursesText}
                </p>

                <span className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-violet-500/10 px-3 text-sm font-semibold text-violet-100">
                  {t.courseAction}
                  <span aria-hidden="true" className="ms-2">
                    →
                  </span>
                </span>
              </Link>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
