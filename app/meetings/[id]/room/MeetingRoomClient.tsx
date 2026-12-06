
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import LiveMeetingRoom from "../../LiveMeetingRoom";
import { supabase } from "@/lib/supabase";
import { useLanguage } from "@/lib/i18n";

type MediaCredentials = {
  serverUrl: string;
  token: string;
};

type MeetingRoomClientProps = {
  meetingId: string;
};

export default function MeetingRoomClient({
  meetingId,
}: MeetingRoomClientProps) {
  const router = useRouter();
  const { language } = useLanguage();

  const startedRef = useRef(false);
  const leavingRef = useRef(false);

  const [credentials, setCredentials] =
    useState<MediaCredentials | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!meetingId || startedRef.current) return;

    startedRef.current = true;

    async function connect() {
      try {
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError || !session?.access_token) {
          throw new Error("Session expired. Please sign in again.");
        }

        const response = await fetch("/api/meetings/token", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ meetingId }),
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            typeof result.error === "string"
              ? result.error
              : "Could not join the meeting."
          );
        }

        if (
          typeof result.serverUrl !== "string" ||
          typeof result.token !== "string"
        ) {
          throw new Error("Invalid meeting credentials.");
        }

        setCredentials({
          serverUrl: result.serverUrl,
          token: result.token,
        });
      } catch (err) {
        console.error("PULSE MEETING ROOM ERROR:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Could not connect to the meeting."
        );
      }
    }

    void connect();
  }, [meetingId]);

  const leaveMeeting = useCallback(async () => {
    if (leavingRef.current) return;

    leavingRef.current = true;

    const { data, error: leaveError } = await supabase.rpc(
      "record_meeting_leave",
      {
        target_meeting_id: meetingId,
      }
    );

    if (leaveError || data !== true) {
      console.error("PULSE MEETING LEAVE ERROR:", leaveError);

      leavingRef.current = false;
      setError("Could not leave the meeting. Please try again.");
      return;
    }

    router.replace("/meetings");
  }, [meetingId, router]);

  const text =
    language === "ar"
      ? {
          title: "قاعة الاجتماع",
          loading: "جارٍ الاتصال بالاجتماع…",
          back: "العودة إلى الاجتماعات",
        }
      : language === "fr"
        ? {
            title: "Salle de réunion",
            loading: "Connexion à la réunion…",
            back: "Retour aux réunions",
          }
        : {
            title: "Meeting room",
            loading: "Connecting to the meeting…",
            back: "Back to meetings",
          };

  if (error) {
    return (
      <main
        dir={language === "ar" ? "rtl" : "ltr"}
        className="flex min-h-[100dvh] w-full items-center justify-center bg-[#080d1c] p-6 text-white"
      >
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#101a2e] p-6 text-center">
          <h1 className="text-xl font-bold">{text.title}</h1>

          <p className="mt-4 break-words text-sm text-red-300">
            {error}
          </p>

          <button
            type="button"
            onClick={() => router.replace("/meetings")}
            className="mt-6 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            {text.back}
          </button>
        </div>
      </main>
    );
  }

  if (!credentials) {
    return (
      <main
        dir={language === "ar" ? "rtl" : "ltr"}
        className="flex min-h-[100dvh] w-full flex-col items-center justify-center gap-4 bg-[#080d1c] text-white"
      >
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/20 border-t-indigo-400" />

        <p className="text-sm text-slate-300">
          {text.loading}
        </p>
      </main>
    );
  }

  return (
    <main
      dir={language === "ar" ? "rtl" : "ltr"}
      className="h-[100dvh] min-h-[100dvh] w-full overflow-hidden bg-[#080d1c]"
    >
      <LiveMeetingRoom
        meetingId={meetingId}
        serverUrl={credentials.serverUrl}
        token={credentials.token}
        language={language}
        onLeave={() => void leaveMeeting()}
      />
    </main>
  );
}
