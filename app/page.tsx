
"use client";

import Link from "next/link";
import { useLanguage, type Language } from "@/lib/i18n";

const translations = {
  fr: {
    nav: ["Accueil", "Fonctionnalités", "À propos"],
    login: "Connexion",
    signup: "Créer un compte",
    tag: "LA NOUVELLE FAÇON D'APPRENDRE",
    title: "L'école évolue.",
    subtitle: "Votre expérience aussi.",
    description:
      "PULSE réunit les élèves et les enseignants dans un espace intelligent pour apprendre, communiquer et progresser ensemble.",
    start: "Découvrir PULSE",
    more: "Explorer la plateforme",
    featuresTitle: "Tout ce dont votre classe a besoin.",
    featuresDesc: "Un seul espace. Plusieurs possibilités.",
    features: [
      ["◉", "Vote en direct", "Évaluez les présentations et partagez vos avis en temps réel."],
      ["▣", "Cours et supports", "Consultez les cours et fichiers partagés avec vos classes."],
      ["◌", "Voix & Vidéo", "Échangez avec vos camarades dans des salles virtuelles."],
      ["◇", "Espace projets", "Les projets et espaces de travail arriveront prochainement."],
    ],
    footer: "Apprendre ensemble. Progresser ensemble.",
  },
  en: {
    nav: ["Home", "Features", "About"],
    login: "Log in",
    signup: "Create account",
    tag: "A NEW WAY TO LEARN",
    title: "Education evolves.",
    subtitle: "So does your experience.",
    description:
      "PULSE brings students and teachers together in one smart space to learn, communicate and grow together.",
    start: "Discover PULSE",
    more: "Explore the platform",
    featuresTitle: "Everything your classroom needs.",
    featuresDesc: "One space. Endless possibilities.",
    features: [
      ["◉", "Live Voting", "Evaluate presentations and share feedback in real time."],
      ["▣", "Courses and materials", "Browse courses and files shared with your classes."],
      ["◌", "Voice & Video", "Connect with classmates in virtual rooms."],
      ["◇", "Project space", "Student project workspaces are coming soon."],
    ],
    footer: "Learn together. Grow together.",
  },
  ar: {
    nav: ["الرئيسية", "المميزات", "حول المنصة"],
    login: "تسجيل الدخول",
    signup: "إنشاء حساب",
    tag: "طريقة جديدة للتعلم",
    title: "المدرسة تتطور.",
    subtitle: "وتجربتك كذلك.",
    description:
      "تجمع PULSE التلاميذ والأساتذة في فضاء ذكي للتعلم والتواصل والتطور معاً.",
    start: "اكتشف PULSE",
    more: "استكشف المنصة",
    featuresTitle: "كل ما يحتاجه قسمك.",
    featuresDesc: "فضاء واحد. إمكانيات متعددة.",
    features: [
      ["◉", "التصويت المباشر", "قيّم العروض وشارك رأيك في الوقت الحقيقي."],
      ["▣", "الدروس والموارد", "تصفح الدروس والملفات المشتركة مع أقسامك."],
      ["◌", "الصوت والفيديو", "تواصل مع زملائك في غرف افتراضية."],
      ["◇", "فضاء المشاريع", "ستتوفر مساحات المشاريع الدراسية قريبًا."],
    ],
    footer: "نتعلم معاً. نتطور معاً.",
  },
};

export default function Home() {
  const { language, setLanguage } = useLanguage();
  const t = translations[language];
  const rtl = language === "ar";
  const availability = language === "fr"
    ? { partial: "Partiellement disponible", coming: "Bientôt disponible" }
    : language === "ar"
      ? { partial: "متاح جزئيًا", coming: "قريبًا" }
      : { partial: "Partially available", coming: "Coming soon" };

  return (
    <main
      dir={rtl ? "rtl" : "ltr"}
      className="min-h-screen overflow-hidden bg-[#080B18] text-white"
    >
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Link href="/" className="text-3xl font-black tracking-widest">
          PULSE<span className="text-violet-400">.</span>
        </Link>

        <nav className="hidden items-center gap-9 text-sm text-slate-300 md:flex">
          {t.nav.map((item, i) => (
            <a
              key={item}
              href={i === 0 ? "#" : i === 1 ? "#features" : "#about"}
              className="transition hover:text-violet-400"
            >
              {item}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as Language)}
            className="rounded-lg border border-white/15 bg-[#11162A] px-3 py-2 text-sm outline-none"
            aria-label="Choose language"
          >
            <option value="fr">FR</option>
            <option value="en">EN</option>
            <option value="ar">AR</option>
          </select>

          <Link
            href="/login"
            className="hidden rounded-lg px-3 py-2 text-sm text-slate-200 transition hover:text-violet-300 sm:block"
          >
            {t.login}
          </Link>

          <Link
            href="/register"
            className="rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold transition hover:bg-violet-500"
          >
            {t.signup}
          </Link>
        </div>
      </header>

      <section className="relative mx-auto flex min-h-[610px] max-w-7xl flex-col items-center justify-center px-6 py-24 text-center">
        <div className="absolute left-1/2 top-1/2 -z-0 h-[450px] w-[450px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-700/20 blur-[130px]" />

        <div className="relative z-10">
          <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-400/10 px-5 py-2 text-xs font-semibold tracking-widest text-violet-300">
            <span className="h-2 w-2 rounded-full bg-violet-400" />
            {t.tag}
          </div>

          <h1 className="text-5xl font-black leading-tight tracking-tight sm:text-7xl md:text-8xl">
            {t.title}
            <br />
            <span className="bg-gradient-to-r from-violet-400 via-fuchsia-400 to-blue-400 bg-clip-text text-transparent">
              {t.subtitle}
            </span>
          </h1>

          <p className="mx-auto mt-8 max-w-2xl text-base leading-8 text-slate-400 sm:text-lg">
            {t.description}
          </p>

          <div className="mt-10 flex flex-col justify-center gap-4 sm:flex-row">
            <Link
              href="/register"
              className="rounded-xl bg-violet-600 px-8 py-4 font-bold shadow-lg shadow-violet-900/30 transition hover:-translate-y-1 hover:bg-violet-500"
            >
              {t.start} →
            </Link>

            <a
              href="#features"
              className="rounded-xl border border-white/15 bg-white/5 px-8 py-4 font-semibold transition hover:bg-white/10"
            >
              {t.more}
            </a>
          </div>
        </div>

        <div className="relative mt-20 w-full max-w-4xl rounded-2xl border border-white/10 bg-[#11162A]/90 p-5 shadow-2xl shadow-violet-950/30 sm:p-8">
          <div className="mb-6 flex items-center justify-between border-b border-white/10 pb-4">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-red-400" />
              <span className="h-3 w-3 rounded-full bg-yellow-400" />
              <span className="h-3 w-3 rounded-full bg-green-400" />
            </div>
            <span className="text-xs tracking-widest text-slate-500">
              PULSE PLATFORM
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-left sm:grid-cols-4">
            {[
              ["◉", "Voting", "Live evaluation"],
              ["▣", "Learning", "Online classes"],
              ["◌", "Community", "Voice & video"],
              ["◇", "Workspace", "School resources"],
            ].map(([icon, name, desc], index) => (
              <div
                key={name}
                className="rounded-xl border border-white/10 bg-white/[0.04] p-4 sm:p-5"
              >
                <div className="mb-4 text-2xl text-violet-400">{icon}</div>
                <div className="font-bold">{name}</div>
                <div className="mt-1 text-xs text-slate-500">{desc}</div>
                <span className="mt-3 inline-flex rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-medium text-slate-300">
                  {index === 1 ? availability.partial : availability.coming}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl px-6 py-24">
        <div className="mb-14 text-center">
          <p className="mb-3 text-sm font-bold tracking-widest text-violet-400">
            PULSE FEATURES
          </p>
          <h2 className="text-3xl font-black sm:text-5xl">
            {t.featuresTitle}
          </h2>
          <p className="mt-4 text-slate-400">{t.featuresDesc}</p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {t.features.map(([icon, title, desc], index) => (
            <div
              key={title}
              className="group rounded-2xl border border-white/10 bg-[#11162A] p-7 transition duration-300 hover:-translate-y-2 hover:border-violet-400/50"
            >
              <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-xl bg-violet-500/10 text-3xl text-violet-400 transition group-hover:bg-violet-500/20">
                {icon}
              </div>
              <h3 className="mb-3 text-xl font-bold">{title}</h3>
              <p className="text-sm leading-7 text-slate-400">{desc}</p>
              <span className="mt-5 inline-flex rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300">
                {index === 1 ? availability.partial : availability.coming}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section id="about" className="border-t border-white/10 px-6 py-12 text-center">
        <div className="text-2xl font-black tracking-widest">
          PULSE<span className="text-violet-400">.</span>
        </div>
        <p className="mt-3 text-sm text-slate-500">{t.footer}</p>
        <p className="mt-5 text-xs text-slate-600">
          © 2026 PULSE. All rights reserved.
        </p>
      </section>
    </main>
  );
}
