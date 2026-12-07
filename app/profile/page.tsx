"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useLanguage, type Language } from "@/lib/i18n";
import { isValidMassarCode, normalizeMassarCode } from "@/lib/massar";

type ToastKind = "success" | "error";

const MAX_AVATAR_SIZE = 5 * 1024 * 1024;
const AVATAR_BUCKET = "avatars";

const copy: Record<
  Language,
  {
    title: string;
    description: string;
    account: string;
    firstName: string;
    lastName: string;
    massar: string;
    massarInvalid: string;
    massarTaken: string;
    save: string;
    saving: string;
    saved: string;
    error: string;
    required: string;
    back: string;
    loading: string;
    profileInfo: string;
    secure: string;
    dismiss: string;
    avatar: string;
    changeAvatar: string;
    uploadAvatar: string;
    uploadingAvatar: string;
    removeAvatar: string;
    invalidAvatar: string;
    avatarTooLarge: string;
    avatarUploaded: string;
    avatarRemoved: string;
    avatarError: string;
    noAvatar: string;
  }
> = {
  fr: {
    title: "Mon profil",
    description: "Gérez vos informations personnelles et gardez votre compte à jour.",
    account: "COMPTE",
    firstName: "Prénom",
    lastName: "Nom",
    massar: "Code Massar",
    massarInvalid: "Le Code Massar doit contenir 5 à 16 lettres ou chiffres.",
    massarTaken: "Ce Code Massar est déjà utilisé.",
    save: "Enregistrer les modifications",
    saving: "Enregistrement...",
    saved: "Profil mis à jour avec succès.",
    error: "Impossible de mettre à jour le profil. Réessayez.",
    required: "Le prénom, le nom et le Code Massar sont obligatoires.",
    back: "Retour au tableau de bord",
    loading: "Chargement du profil...",
    profileInfo: "Informations personnelles",
    secure: "Vos informations sont protégées et accessibles uniquement selon les autorisations de votre compte.",
    dismiss: "Fermer",
    avatar: "Photo de profil",
    changeAvatar: "Choisir une photo",
    uploadAvatar: "Enregistrer la photo",
    uploadingAvatar: "Envoi en cours...",
    removeAvatar: "Supprimer la photo",
    invalidAvatar: "Format non accepté. Utilisez JPG, PNG ou WebP.",
    avatarTooLarge: "La photo ne doit pas dépasser 5 Mo.",
    avatarUploaded: "Photo de profil mise à jour.",
    avatarRemoved: "Photo de profil supprimée.",
    avatarError: "Impossible de modifier la photo. Réessayez.",
    noAvatar: "Aucune photo sélectionnée.",
  },
  en: {
    title: "My profile",
    description: "Manage your personal information and keep your account up to date.",
    account: "ACCOUNT",
    firstName: "First name",
    lastName: "Last name",
    massar: "Massar Code",
    massarInvalid: "A Massar code must contain 5 to 16 letters or digits.",
    massarTaken: "This Massar code is already in use.",
    save: "Save changes",
    saving: "Saving...",
    saved: "Your profile has been updated successfully.",
    error: "Could not update your profile. Please try again.",
    required: "First name, last name and Massar Code are required.",
    back: "Back to dashboard",
    loading: "Loading your profile...",
    profileInfo: "Personal information",
    secure: "Your information is protected and accessible according to your account permissions.",
    dismiss: "Dismiss",
    avatar: "Profile picture",
    changeAvatar: "Choose a picture",
    uploadAvatar: "Save picture",
    uploadingAvatar: "Uploading...",
    removeAvatar: "Remove picture",
    invalidAvatar: "Unsupported format. Use JPG, PNG or WebP.",
    avatarTooLarge: "The picture must not exceed 5 MB.",
    avatarUploaded: "Profile picture updated.",
    avatarRemoved: "Profile picture removed.",
    avatarError: "Could not update the picture. Please try again.",
    noAvatar: "No picture selected.",
  },
  ar: {
    title: "ملفي الشخصي",
    description: "قم بإدارة معلوماتك الشخصية وحافظ على تحديث حسابك.",
    account: "الحساب",
    firstName: "الاسم الشخصي",
    lastName: "الاسم العائلي",
    massar: "رمز مسار",
    massarInvalid: "يجب أن يتكوّن رمز مسار من 5 إلى 16 حرفًا أو رقمًا.",
    massarTaken: "رمز مسار هذا مستعمل بالفعل.",
    save: "حفظ التغييرات",
    saving: "جارٍ الحفظ...",
    saved: "تم تحديث ملفك الشخصي بنجاح.",
    error: "تعذر تحديث الملف الشخصي. حاول مرة أخرى.",
    required: "الاسم الشخصي والعائلي ورمز مسار مطلوبة.",
    back: "العودة إلى لوحة التحكم",
    loading: "جارٍ تحميل الملف الشخصي...",
    profileInfo: "المعلومات الشخصية",
    secure: "معلوماتك محمية ويتم الوصول إليها وفقاً لصلاحيات حسابك.",
    dismiss: "إغلاق",
    avatar: "الصورة الشخصية",
    changeAvatar: "اختيار صورة",
    uploadAvatar: "حفظ الصورة",
    uploadingAvatar: "جارٍ رفع الصورة...",
    removeAvatar: "حذف الصورة",
    invalidAvatar: "صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP.",
    avatarTooLarge: "يجب ألا يتجاوز حجم الصورة 5 ميغابايت.",
    avatarUploaded: "تم تحديث الصورة الشخصية.",
    avatarRemoved: "تم حذف الصورة الشخصية.",
    avatarError: "تعذر تحديث الصورة. حاول مرة أخرى.",
    noAvatar: "لم يتم اختيار صورة.",
  },
};

export default function ProfilePage() {
  const router = useRouter();
  const { language } = useLanguage();
  const t = copy[language];

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [avatarSaving, setAvatarSaving] = useState(false);

  const [userId, setUserId] = useState<string | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [massar, setMassar] = useState("");

  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [avatarDisplayUrl, setAvatarDisplayUrl] = useState<string | null>(null);
  const [selectedAvatar, setSelectedAvatar] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    kind: ToastKind;
  } | null>(null);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (message: string, kind: ToastKind) => {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
      }

      setToast({ message, kind });

      toastTimer.current = setTimeout(() => {
        setToast(null);
        toastTimer.current = null;
      }, 4000);
    },
    []
  );

  const dismissToast = useCallback(() => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
      toastTimer.current = null;
    }

    setToast(null);
  }, []);

  const loadProfile = useCallback(async () => {
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data, error } = await supabase
        .from("profiles")
        .select("first_name, last_name, massar, avatar_url")
        .eq("id", user.id)
        .single();

      if (error || !data) {
        showToast(t.error, "error");
        return;
      }

      setUserId(user.id);
      setFirstName(data.first_name ?? "");
      setLastName(data.last_name ?? "");
      const savedMassar = data.massar ?? "";
      setMassar(savedMassar.startsWith("PENDING-") ? "" : savedMassar);

      const savedAvatarPath = data.avatar_url ?? null;
      setAvatarPath(savedAvatarPath);

      if (savedAvatarPath) {
        const { data: signedData, error: signedError } =
          await supabase.storage
            .from(AVATAR_BUCKET)
            .createSignedUrl(savedAvatarPath, 3600);

        if (!signedError && signedData?.signedUrl) {
          setAvatarDisplayUrl(signedData.signedUrl);
        } else {
          setAvatarDisplayUrl(null);
        }
      } else {
        setAvatarDisplayUrl(null);
      }
    } catch {
      showToast(t.error, "error");
    } finally {
      setLoading(false);
    }
  }, [router, showToast, t.error]);

  useEffect(() => {
    const task = window.setTimeout(() => {
      void loadProfile();
    }, 0);

    return () => window.clearTimeout(task);
  }, [loadProfile]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
      }
    };
  }, []);

  function handleAvatarSelection(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      showToast(t.invalidAvatar, "error");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_AVATAR_SIZE) {
      showToast(t.avatarTooLarge, "error");
      event.target.value = "";
      return;
    }

    setSelectedAvatar(file);

    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatarPreview(reader.result);
      }
    };

    reader.onerror = () => {
      setSelectedAvatar(null);
      setAvatarPreview(null);
      showToast(t.avatarError, "error");
    };

    reader.readAsDataURL(file);
  }

  async function uploadAvatar() {
    if (!userId || !selectedAvatar || avatarSaving) return;

    setAvatarSaving(true);

    let uploadedPath: string | null = null;

    try {
      const extensionByType: Record<string, string> = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
      };

      const extension = extensionByType[selectedAvatar.type];

      if (!extension) {
        showToast(t.invalidAvatar, "error");
        return;
      }

      const newPath = `${userId}/avatar-${Date.now()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from(AVATAR_BUCKET)
        .upload(newPath, selectedAvatar, {
          cacheControl: "3600",
          contentType: selectedAvatar.type,
          upsert: false,
        });

      if (uploadError) {
        showToast(t.avatarError, "error");
        return;
      }

      uploadedPath = newPath;

      const { data: updatedProfile, error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: newPath })
        .eq("id", userId)
        .select("id")
        .maybeSingle();

      if (updateError || !updatedProfile) {
        await supabase.storage.from(AVATAR_BUCKET).remove([newPath]);
        showToast(t.avatarError, "error");
        return;
      }

      const previousPath = avatarPath;

      setAvatarPath(newPath);

      const { data: signedData, error: signedError } = await supabase.storage
        .from(AVATAR_BUCKET)
        .createSignedUrl(newPath, 3600);

      if (!signedError && signedData?.signedUrl) {
        setAvatarDisplayUrl(signedData.signedUrl);
      } else {
        setAvatarDisplayUrl(null);
      }

      setSelectedAvatar(null);
      setAvatarPreview(null);

      if (avatarInputRef.current) {
        avatarInputRef.current.value = "";
      }

      if (previousPath && previousPath !== newPath) {
        await supabase.storage.from(AVATAR_BUCKET).remove([previousPath]);
      }

      showToast(t.avatarUploaded, "success");
    } catch {
      if (uploadedPath) {
        await supabase.storage.from(AVATAR_BUCKET).remove([uploadedPath]);
      }

      showToast(t.avatarError, "error");
    } finally {
      setAvatarSaving(false);
    }
  }

  async function removeAvatar() {
    if (!userId || !avatarPath || avatarSaving) return;

    setAvatarSaving(true);

    try {
      const { data: updatedProfile, error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: null })
        .eq("id", userId)
        .select("id")
        .maybeSingle();

      if (updateError || !updatedProfile) {
        showToast(t.avatarError, "error");
        return;
      }

      setAvatarPath(null);
      setAvatarDisplayUrl(null);
      setAvatarPreview(null);
      setSelectedAvatar(null);

      if (avatarInputRef.current) {
        avatarInputRef.current.value = "";
      }

      const { error: removeError } = await supabase.storage
        .from(AVATAR_BUCKET)
        .remove([avatarPath]);

      if (removeError) {
        showToast(t.avatarError, "error");
        return;
      }

      showToast(t.avatarRemoved, "success");
    } catch {
      showToast(t.avatarError, "error");
    } finally {
      setAvatarSaving(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!userId || saving) return;

    const cleanFirstName = firstName.trim();
    const cleanLastName = lastName.trim();
    const cleanMassar = normalizeMassarCode(massar);

    if (!cleanFirstName || !cleanLastName || !cleanMassar) {
      showToast(t.required, "error");
      return;
    }

    if (!isValidMassarCode(cleanMassar)) {
      showToast(t.massarInvalid, "error");
      return;
    }

    setSaving(true);

    try {
      const { error: massarError } = await supabase.rpc("set_own_massar_code", {
        target_code: cleanMassar,
      });

      if (massarError) {
        const errorText = massarError.message.toLowerCase();
        showToast(
          errorText.includes("massar_taken") || errorText.includes("already in use")
            ? t.massarTaken
            : t.error,
          "error"
        );
        return;
      }

      const { data, error } = await supabase
        .from("profiles")
        .update({
          first_name: cleanFirstName,
          last_name: cleanLastName,
        })
        .eq("id", userId)
        .select("id")
        .maybeSingle();

      if (error || !data) {
        showToast(t.error, "error");
        return;
      }

      setFirstName(cleanFirstName);
      setLastName(cleanLastName);
      setMassar(cleanMassar);
      showToast(t.saved, "success");
    } catch {
      showToast(t.error, "error");
    } finally {
      setSaving(false);
    }
  }

  const initials =
    `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toUpperCase() ||
    "P";

  const visibleAvatar = avatarPreview || avatarDisplayUrl;

  return (
    <main
      dir={language === "ar" ? "rtl" : "ltr"}
      className="relative min-h-screen overflow-hidden bg-[#080d1c] px-4 py-8 text-white sm:px-6 lg:px-10"
    >
      <div className="pointer-events-none absolute -left-32 top-20 h-72 w-72 rounded-full bg-violet-600/10 blur-[100px]" />
      <div className="pointer-events-none absolute -right-32 bottom-0 h-80 w-80 rounded-full bg-blue-600/10 blur-[110px]" />

      {toast && (
        <div
          role={toast.kind === "error" ? "alert" : "status"}
          aria-live={toast.kind === "error" ? "assertive" : "polite"}
          className={`fixed top-5 z-50 flex w-[calc(100%-2rem)] max-w-md items-start gap-3 rounded-2xl border p-4 shadow-2xl backdrop-blur-xl sm:w-auto ${
            language === "ar" ? "left-4 sm:left-6" : "right-4 sm:right-6"
          } ${
            toast.kind === "success"
              ? "border-emerald-400/20 bg-[#10251f]/95 text-emerald-100"
              : "border-red-400/20 bg-[#29151b]/95 text-red-100"
          }`}
        >
          <span className="mt-0.5 text-lg" aria-hidden="true">
            {toast.kind === "success" ? "✓" : "!"}
          </span>

          <p className="flex-1 text-sm leading-6">{toast.message}</p>

          <button
            type="button"
            onClick={dismissToast}
            aria-label={t.dismiss}
            className="rounded-lg px-2 py-1 text-sm opacity-70 transition hover:bg-white/10 hover:opacity-100"
          >
            ×
          </button>
        </div>
      )}

      <div className="relative mx-auto max-w-4xl">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:border-violet-400/30 hover:bg-violet-500/10 hover:text-white"
        >
          <span aria-hidden="true">{language === "ar" ? "→" : "←"}</span>
          {t.back}
        </Link>

        <header className="mb-8 mt-9">
          <p className="text-xs font-bold tracking-[0.22em] text-violet-300">
            PULSE · {t.account}
          </p>

          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
            {t.title}
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">
            {t.description}
          </p>
        </header>

        {loading ? (
          <section
            role="status"
            aria-label={t.loading}
            className="rounded-3xl border border-white/[0.08] bg-[#111a30]/90 p-6 shadow-xl sm:p-8"
          >
            <div className="flex animate-pulse items-center gap-4">
              <div className="h-16 w-16 rounded-2xl bg-white/10" />
              <div className="flex-1 space-y-3">
                <div className="h-4 w-40 rounded bg-white/10" />
                <div className="h-3 w-56 max-w-full rounded bg-white/[0.06]" />
              </div>
            </div>

            <div className="mt-9 grid gap-5 sm:grid-cols-2">
              <div className="h-20 rounded-xl bg-white/[0.05]" />
              <div className="h-20 rounded-xl bg-white/[0.05]" />
            </div>

            <p className="mt-6 text-sm text-slate-400">{t.loading}</p>
          </section>
        ) : (
          <div className="space-y-5">
            <section className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[#111a30]/90 shadow-2xl shadow-black/20">
              <div className="h-1.5 bg-gradient-to-r from-violet-600 via-indigo-500 to-blue-500" />

              <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-8">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-violet-300/20 bg-gradient-to-br from-violet-500/25 to-blue-500/20 text-xl font-bold text-violet-100 shadow-lg shadow-violet-950/20">
                  {visibleAvatar ? (
                    <Image
                      src={visibleAvatar}
                      alt={t.avatar}
                      width={80}
                      height={80}
                      unoptimized
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </div>

                <div className="min-w-0">
                  <p className="text-lg font-semibold text-white">
                    {[firstName.trim(), lastName.trim()]
                      .filter(Boolean)
                      .join(" ") || "PULSE"}
                  </p>

                  <p className="mt-1 text-sm text-slate-400">
                    {t.profileInfo}
                  </p>
                </div>

                <div className="sm:ms-auto">
                  <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/15 bg-emerald-400/[0.07] px-3 py-1.5 text-xs font-medium text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    PULSE
                  </span>
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-white/[0.08] bg-[#111a30]/90 p-5 shadow-xl shadow-black/10 sm:p-8">
              <div className="mb-6">
                <h2 className="text-lg font-semibold text-white">
                  {t.avatar}
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-400">
                  JPG, PNG, WebP · 5 MB maximum
                </p>
              </div>

              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#080d1c] text-2xl font-bold text-violet-100">
                  {visibleAvatar ? (
                    <Image
                      src={visibleAvatar}
                      alt={t.avatar}
                      width={96}
                      height={96}
                      unoptimized
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-3">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={avatarSaving}
                    onChange={handleAvatarSelection}
                    className="block w-full text-sm text-slate-400 file:me-3 file:cursor-pointer file:rounded-xl file:border-0 file:bg-violet-500/15 file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-violet-200 hover:file:bg-violet-500/25 disabled:opacity-50"
                    aria-label={t.changeAvatar}
                  />

                  {selectedAvatar && (
                    <p className="break-all text-xs text-slate-400">
                      {selectedAvatar.name}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!selectedAvatar || avatarSaving}
                      onClick={() => void uploadAvatar()}
                      className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {avatarSaving && (
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      )}
                      {avatarSaving ? t.uploadingAvatar : t.uploadAvatar}
                    </button>

                    {avatarPath && (
                      <button
                        type="button"
                        disabled={avatarSaving}
                        onClick={() => void removeAvatar()}
                        className="inline-flex min-h-10 items-center justify-center rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-2 text-sm font-medium text-red-200 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {t.removeAvatar}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>

            <form
              onSubmit={submit}
              className="rounded-3xl border border-white/[0.08] bg-[#111a30]/90 p-5 shadow-xl shadow-black/10 sm:p-8"
            >
              <div className="mb-7">
                <h2 className="text-lg font-semibold text-white">
                  {t.profileInfo}
                </h2>

                <p className="mt-2 text-sm leading-6 text-slate-400">
                  {t.secure}
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="profile-first-name"
                    className="mb-2 block text-sm font-medium text-slate-200"
                  >
                    {t.firstName}
                  </label>

                  <input
                    id="profile-first-name"
                    value={firstName}
                    maxLength={100}
                    autoComplete="given-name"
                    required
                    disabled={saving}
                    onChange={(event) => setFirstName(event.target.value)}
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-[#080d1c] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 hover:border-white/20 focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 disabled:cursor-not-allowed disabled:opacity-60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-last-name"
                    className="mb-2 block text-sm font-medium text-slate-200"
                  >
                    {t.lastName}
                  </label>

                  <input
                    id="profile-last-name"
                    value={lastName}
                    maxLength={100}
                    autoComplete="family-name"
                    required
                    disabled={saving}
                    onChange={(event) => setLastName(event.target.value)}
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-[#080d1c] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 hover:border-white/20 focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 disabled:cursor-not-allowed disabled:opacity-60"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="profile-massar"
                    className="mb-2 block text-sm font-medium text-slate-200"
                  >
                    {t.massar}
                  </label>

                  <input
                    id="profile-massar"
                    value={massar}
                    maxLength={16}
                    autoComplete="off"
                    required
                    disabled={saving}
                    onChange={(event) => setMassar(event.target.value.toUpperCase())}
                    className="min-h-12 w-full rounded-xl border border-white/10 bg-[#080d1c] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 hover:border-white/20 focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 disabled:cursor-not-allowed disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="mt-8 flex flex-col-reverse gap-3 border-t border-white/[0.07] pt-6 sm:flex-row sm:items-center sm:justify-end">
                <button
                  type="submit"
                  disabled={saving || !userId}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-950/30 transition hover:bg-violet-500 hover:shadow-violet-900/30 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  )}
                  {saving ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}
