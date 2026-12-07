
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/lib/i18n";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl = "https://pulse-two-omega-23.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),

  title: {
    default: "PULSE | Plateforme d'apprentissage",
    template: "%s | PULSE",
  },

  description:
    "PULSE réunit les élèves et les enseignants dans un espace numérique pour apprendre, partager des cours, participer aux votes et collaborer.",

  applicationName: "PULSE",

  openGraph: {
    type: "website",
    locale: "fr_FR",
    url: siteUrl,
    siteName: "PULSE",
    title: "PULSE | Plateforme d'apprentissage",
    description:
      "Un espace numérique pour les élèves et les enseignants : apprentissage, cours, votes et collaboration.",
  },

  twitter: {
    card: "summary",
    title: "PULSE | Plateforme d'apprentissage",
    description:
      "Un espace numérique pour apprendre et collaborer entre élèves et enseignants.",
  },
};

export default function RootLayout({
  children,
}: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
