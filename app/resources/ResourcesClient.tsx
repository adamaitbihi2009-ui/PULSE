
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useLanguage } from "@/lib/i18n";

type Resource = {
  id: string;
  title: string;
  subject: string;
  class_id: string;
  file_path: string;
  created_at: string;
};

type Classroom = {
  id: string;
  name: string;
};

const BUCKET = "course-files";

export default function ResourcesClient() {
  const router = useRouter();
  const { language } = useLanguage();

  const [resources, setResources] = useState<Resource[]>([]);
  const [classes, setClasses] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const isArabic = language === "ar";
  const isEnglish = language === "en";

  const text = {
    title: isArabic ? "مواردي التعليمية" : isEnglish ? "My resources" : "Mes ressources",
    subtitle: isArabic
      ? "جميع الملفات التعليمية المشتركة مع أقسامك."
      : isEnglish
        ? "All learning files shared with your classes."
        : "Tous les fichiers pédagogiques partagés avec vos classes.",
    back: isArabic ? "لوحة التحكم" : isEnglish ? "Dashboard" : "Tableau de bord",
    loading: isArabic ? "جارٍ تحميل الموارد..." : isEnglish ? "Loading resources..." : "Chargement des ressources...",
    empty: isArabic ? "لا توجد ملفات تعليمية متاحة حاليًا." : isEnglish ? "No learning files are available yet." : "Aucune ressource disponible pour le moment.",
    error: isArabic ? "تعذر تحميل الموارد." : isEnglish ? "Could not load resources." : "Impossible de charger les ressources.",
    retry: isArabic ? "إعادة المحاولة" : isEnglish ? "Try again" : "Réessayer",
    open: isArabic ? "فتح" : isEnglish ? "Open" : "Ouvrir",
    download: isArabic ? "تنزيل" : isEnglish ? "Download" : "Télécharger",
    noClass: isArabic ? "قسم غير محدد" : isEnglish ? "Unknown class" : "Classe inconnue",
  };

  const loadResources = useCallback(async () => {
    setLoading(true);
    setError(false);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        router.push("/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profileError) throw profileError;

      if (!profile || !["student", "teacher"].includes(profile.role)) {
        throw new Error("Unauthorized");
      }

      let classIds: string[] = [];

      if (profile.role === "teacher") {
        const { data, error: classesError } = await supabase
          .from("classes")
          .select("id, name")
          .eq("teacher_id", user.id)
          .order("name");

        if (classesError) throw classesError;

        setClasses(data ?? []);
        classIds = (data ?? []).map((item) => item.id);
      } else {
        const {
          data: memberships,
          error: membershipError,
        } = await supabase
          .from("class_members")
          .select("class_id")
          .eq("student_id", user.id);

        if (membershipError) throw membershipError;

        classIds = (memberships ?? []).map((item) => item.class_id);

        if (classIds.length > 0) {
          const { data, error: classesError } = await supabase
            .from("classes")
            .select("id, name")
            .in("id", classIds)
            .order("name");

          if (classesError) throw classesError;

          setClasses(data ?? []);
        } else {
          setClasses([]);
        }
      }

      if (classIds.length === 0) {
        setResources([]);
        return;
      }

      const { data, error: resourcesError } = await supabase
        .from("courses")
        .select("id, title, subject, class_id, file_path, created_at")
        .in("class_id", classIds)
        .not("file_path", "is", null)
        .order("created_at", { ascending: false });

      if (resourcesError) throw resourcesError;

      setResources(
        (data ?? []).filter(
          (item): item is Resource =>
            typeof item.file_path === "string" &&
            item.file_path.length > 0
        )
      );
    } catch (err) {
      console.error("PULSE resources loading error:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadResources();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadResources]);

  async function openResource(resource: Resource, download = false) {
    if (busyId) return;

    setBusyId(resource.id);

    try {
      const fileName = resource.file_path.split("/").pop() ?? "resource";

      const { data, error: storageError } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(
          resource.file_path,
          60,
          download ? { download: fileName } : undefined
        );

      if (storageError || !data?.signedUrl) {
        throw storageError ?? new Error("Missing URL");
      }

      if (download) {
        window.location.assign(data.signedUrl);
      } else {
        window.open(data.signedUrl, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      console.error("PULSE resource opening error:", err);
      alert(text.error);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#080d1c] px-4 py-8 text-white sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <Link
          href="/dashboard"
          className="text-sm font-medium text-violet-300 hover:text-white"
        >
          ← {text.back}
        </Link>

        <header className="mt-8">
          <p className="text-xs font-semibold tracking-[0.2em] text-violet-300">
            PULSE · RESOURCES
          </p>

          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">
            {text.title}
          </h1>

          <p className="mt-3 text-sm text-slate-400">
            {text.subtitle}
          </p>
        </header>

        {loading ? (
          <div className="mt-8 rounded-2xl border border-white/10 bg-[#111a30] p-10 text-center text-sm text-slate-300">
            {text.loading}
          </div>
        ) : error ? (
          <div className="mt-8 rounded-2xl border border-red-400/20 bg-red-400/5 p-6">
            <p className="text-sm text-red-100">{text.error}</p>

            <button
              onClick={() => void loadResources()}
              className="mt-4 rounded-xl border border-red-300/25 px-4 py-3 text-sm"
            >
              {text.retry}
            </button>
          </div>
        ) : resources.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center text-sm text-slate-300">
            {text.empty}
          </div>
        ) : (
          <section className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {resources.map((resource) => {
              const className =
                classes.find((item) => item.id === resource.class_id)?.name ??
                text.noClass;

              return (
                <article
                  key={resource.id}
                  className="flex flex-col rounded-2xl border border-white/10 bg-[#111a30] p-5"
                >
                  <span className="w-fit rounded-full border border-violet-300/20 bg-violet-400/10 px-3 py-1 text-xs text-violet-100">
                    {resource.subject}
                  </span>

                  <h2 className="mt-4 break-words text-lg font-semibold">
                    {resource.title}
                  </h2>

                  <p className="mt-2 text-xs text-slate-400">
                    {className}
                  </p>

                  <div className="mt-auto grid grid-cols-2 gap-2 pt-5">
                    <button
                      onClick={() => void openResource(resource)}
                      disabled={busyId !== null}
                      className="min-h-11 rounded-xl border border-violet-400/25 bg-violet-500/10 px-3 text-sm font-semibold text-violet-100 hover:bg-violet-500/20 disabled:opacity-50"
                    >
                      ↗ {text.open}
                    </button>

                    <button
                      onClick={() => void openResource(resource, true)}
                      disabled={busyId !== null}
                      className="min-h-11 rounded-xl border border-white/10 px-3 text-sm font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-50"
                    >
                      ↓ {text.download}
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}
