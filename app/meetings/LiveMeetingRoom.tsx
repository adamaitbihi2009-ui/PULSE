
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Image from "next/image";
import {
  ConnectionState,
  Room,
  RoomEvent,
  Track,
} from "livekit-client";
import type { Language } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

type Props = {
  meetingId: string;
  serverUrl: string;
  token: string;
  language: Language;
  onLeave: () => void;
};

type ModerationAction =
  | "mute-one"
  | "mute-all"
  | "lock-mic"
  | "unlock-mic"
  | "lock-camera"
  | "unlock-camera"
  | "remove";

type ParticipantMetadata = {
  userId?: string;
  isHost?: boolean;
  avatarUrl?: string | null;
};

type MediaParticipant = {
  id: string;
  identity: string;
  userId: string;
  name: string;
  track?: Track;
  audio?: Track;
  avatarUrl?: string;
  local: boolean;
  host: boolean;
  micMuted: boolean;
  cameraOn: boolean;
};

type ChatMessage = {
  id: string;
  name: string;
  text: string;
  host: boolean;
  local: boolean;
  time: string;
};

type HandMessage = {
  type: "hand";
  raised: boolean;
};

type ChatData = {
  type: "chat";
  text: string;
  id?: string;
  time?: string;
};

const copy: Record<Language, Record<string, string>> = {
  fr: {
    connect: "Connexion à la réunion…",
    failed: "Connexion impossible. Vérifiez votre réseau et réessayez.",
    mic: "Microphone",
    camera: "Caméra",
    share: "Partager l’écran",
    stopShare: "Arrêter le partage",
    leave: "Quitter",
    enable: "Activer",
    disable: "Désactiver",
    participants: "Participants",
    noVideo: "Aucune caméra active",
    permission: "Autorisez l’accès au microphone ou à la caméra dans votre navigateur.",
    host: "HOST",
    chat: "Discussion",
    message: "Écrire un message…",
    send: "Envoyer",
    online: "En ligne",
    emptyChat: "Aucun message pour le moment.",
    you: "Vous",
    media: "Salle de réunion",
    deafen: "Deafen",
    undeafen: "Undeafen",
    raise: "Lever la main",
    lower: "Baisser la main",
    muteOne: "Couper le micro",
    muteAll: "Couper tous les micros",
    lockMic: "Verrouiller le micro",
    unlockMic: "Déverrouiller le micro",
    lockCamera: "Verrouiller la caméra",
    unlockCamera: "Déverrouiller la caméra",
    remove: "Retirer de la réunion",
    grid: "Vue grille",
    speaker: "Vue intervenant",
    settings: "Paramètres",
    meetingInfo: "Informations de réunion",
    copyLink: "Copier le lien",
    copied: "Lien copié",
    close: "Fermer",
    settingsTitle: "Paramètres audio et vidéo",
    microphoneStatus: "État du microphone",
    cameraStatus: "État de la caméra",
    on: "Activé",
    off: "Désactivé",
    moderationError: "Impossible de modifier les paramètres du participant.",
    muteSuccess: "Microphone coupé.",
    muteAllSuccess: "Tous les microphones ont été coupés.",
    lockSuccess: "Permission verrouillée.",
    unlockSuccess: "Permission déverrouillée.",
    removeSuccess: "Participant retiré.",
    handRaised: "Main levée",
    activeSpeaker: "Intervenant actif",
    meetingId: "ID de réunion",
    muted: "Micro coupé",
    unmuted: "Micro actif",
    cameraOn: "Caméra activée",
    cameraOff: "Caméra désactivée",
    noParticipants: "Aucun participant",
    participantList: "Liste des participants",
    locked: "Verrouillé",
    unlocked: "Déverrouillé",
    confirmRemove: "Retirer ce participant de la réunion ?",
    messages: "messages",
    hostOnly: "Seul le Host désigné peut gérer les participants.",
  },
  en: {
    connect: "Connecting to the meeting…",
    failed: "Could not connect. Check your network and try again.",
    mic: "Microphone",
    camera: "Camera",
    share: "Share screen",
    stopShare: "Stop sharing",
    leave: "Leave",
    enable: "Enable",
    disable: "Disable",
    participants: "Participants",
    noVideo: "No active camera",
    permission: "Allow microphone or camera access in your browser.",
    host: "HOST",
    chat: "Chat",
    message: "Write a message…",
    send: "Send",
    online: "Online",
    emptyChat: "No messages yet.",
    you: "You",
    media: "Meeting room",
    deafen: "Deafen",
    undeafen: "Undeafen",
    raise: "Raise hand",
    lower: "Lower hand",
    muteOne: "Mute microphone",
    muteAll: "Mute everyone",
    lockMic: "Lock microphone",
    unlockMic: "Unlock microphone",
    lockCamera: "Lock camera",
    unlockCamera: "Unlock camera",
    remove: "Remove from meeting",
    grid: "Grid view",
    speaker: "Speaker view",
    settings: "Settings",
    meetingInfo: "Meeting information",
    copyLink: "Copy meeting link",
    copied: "Link copied",
    close: "Close",
    settingsTitle: "Audio and video settings",
    microphoneStatus: "Microphone status",
    cameraStatus: "Camera status",
    on: "On",
    off: "Off",
    moderationError: "Could not change participant settings.",
    muteSuccess: "Microphone muted.",
    muteAllSuccess: "All microphones have been muted.",
    lockSuccess: "Permission locked.",
    unlockSuccess: "Permission unlocked.",
    removeSuccess: "Participant removed.",
    handRaised: "Hand raised",
    activeSpeaker: "Active speaker",
    meetingId: "Meeting ID",
    muted: "Microphone muted",
    unmuted: "Microphone active",
    cameraOn: "Camera on",
    cameraOff: "Camera off",
    noParticipants: "No participants",
    participantList: "Participants list",
    locked: "Locked",
    unlocked: "Unlocked",
    confirmRemove: "Remove this participant from the meeting?",
    messages: "messages",
    hostOnly: "Only the assigned Host can manage participants.",
  },
  ar: {
    connect: "جارٍ الاتصال بالاجتماع…",
    failed: "تعذّر الاتصال. تحقق من الشبكة ثم أعد المحاولة.",
    mic: "الميكروفون",
    camera: "الكاميرا",
    share: "مشاركة الشاشة",
    stopShare: "إيقاف المشاركة",
    leave: "مغادرة",
    enable: "تشغيل",
    disable: "إيقاف",
    participants: "المشاركون",
    noVideo: "لا توجد كاميرا نشطة",
    permission: "اسمح بالوصول إلى الميكروفون أو الكاميرا من المتصفح.",
    host: "المضيف",
    chat: "المحادثة",
    message: "اكتب رسالة…",
    send: "إرسال",
    online: "متصل",
    emptyChat: "لا توجد رسائل بعد.",
    you: "أنت",
    media: "قاعة الاجتماع",
    deafen: "إيقاف سماع الآخرين",
    undeafen: "تشغيل سماع الآخرين",
    raise: "رفع اليد",
    lower: "إنزال اليد",
    muteOne: "كتم الميكروفون",
    muteAll: "كتم جميع الميكروفونات",
    lockMic: "قفل الميكروفون",
    unlockMic: "فتح قفل الميكروفون",
    lockCamera: "قفل الكاميرا",
    unlockCamera: "فتح قفل الكاميرا",
    remove: "إزالة من الاجتماع",
    grid: "عرض الشبكة",
    speaker: "عرض المتحدث",
    settings: "الإعدادات",
    meetingInfo: "معلومات الاجتماع",
    copyLink: "نسخ رابط الاجتماع",
    copied: "تم نسخ الرابط",
    close: "إغلاق",
    settingsTitle: "إعدادات الصوت والفيديو",
    microphoneStatus: "حالة الميكروفون",
    cameraStatus: "حالة الكاميرا",
    on: "يعمل",
    off: "متوقف",
    moderationError: "تعذر تغيير إعدادات المشارك.",
    muteSuccess: "تم كتم الميكروفون.",
    muteAllSuccess: "تم كتم جميع الميكروفونات.",
    lockSuccess: "تم قفل الصلاحية.",
    unlockSuccess: "تم فتح الصلاحية.",
    removeSuccess: "تمت إزالة المشارك.",
    handRaised: "رفع اليد",
    activeSpeaker: "المتحدث الحالي",
    meetingId: "معرّف الاجتماع",
    muted: "الميكروفون مكتوم",
    unmuted: "الميكروفون يعمل",
    cameraOn: "الكاميرا تعمل",
    cameraOff: "الكاميرا متوقفة",
    noParticipants: "لا يوجد مشاركون",
    participantList: "قائمة المشاركين",
    locked: "مقفل",
    unlocked: "مفتوح",
    confirmRemove: "هل تريد إزالة هذا المشارك من الاجتماع؟",
    messages: "رسائل",
    hostOnly: "المضيف المعيّن فقط يمكنه التحكم في المشاركين.",
  },
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidUserId(value?: string): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

function getParticipantMetadata(metadata?: string): ParticipantMetadata {
  try {
    if (!metadata) return {};

    const parsed: unknown = JSON.parse(metadata);

    if (typeof parsed !== "object" || parsed === null) return {};

    return parsed as ParticipantMetadata;
  } catch {
    return {};
  }
}

function getParticipantUserId(
  identity: string,
  metadata?: string
): string {
  const metadataUserId = getParticipantMetadata(metadata).userId;

  if (isValidUserId(metadataUserId)) {
    return metadataUserId;
  }

  return isValidUserId(identity) ? identity : "";
}

function getParticipantAvatarUrl(
  metadata?: string
): string | undefined {
  const avatarUrl = getParticipantMetadata(metadata).avatarUrl;

  if (
    typeof avatarUrl === "string" &&
    avatarUrl.startsWith("https://")
  ) {
    return avatarUrl;
  }

  return undefined;
}

function isAssignedHost(metadata?: string) {
  return getParticipantMetadata(metadata).isHost === true;
}

function MediaTile({
  participant,
  hostLabel,
  handRaised,
  activeSpeaker,
  deafened,
  avatarUrl,
}: {
  participant: MediaParticipant;
  hostLabel: string;
  handRaised: boolean;
  activeSpeaker: boolean;
  deafened: boolean;
  avatarUrl?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const element = videoRef.current;
    if (!element || !participant.track) return;

    participant.track.attach(element);

    return () => {
      participant.track?.detach(element);
    };
  }, [participant.track]);

  return (
    <div
      className={`relative aspect-video min-h-36 overflow-hidden rounded-xl border bg-[#080d1c] ${
        activeSpeaker
          ? "border-emerald-400 ring-2 ring-emerald-400/30"
          : "border-white/10"
      }`}
    >
      {participant.track ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={participant.local || deafened}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full min-h-36 flex-col items-center justify-center gap-3 text-slate-300">
          {avatarUrl ? (
            <Image
              src={avatarUrl}
              alt={participant.name}
              width={80}
              height={80}
              unoptimized
              className="h-14 w-14 rounded-full border border-white/10 object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-500/20 text-xl font-bold text-indigo-200">
              {participant.name.slice(0, 1).toUpperCase()}
            </div>
          )}

          <span className="text-sm">{participant.name}</span>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/90 to-transparent px-3 pb-3 pt-8">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="truncate text-sm font-medium text-white">
            {participant.name}
            {participant.local ? " (You)" : ""}
          </span>

          {participant.host && (
            <span className="rounded-md bg-amber-400 px-2 py-1 text-[10px] font-bold text-black">
              {hostLabel}
            </span>
          )}

          {handRaised && (
            <span title="Hand raised" className="text-lg">
              ✋
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {participant.micMuted && <span title="Microphone muted">🔇</span>}
          {!participant.cameraOn && <span title="Camera off">📷</span>}
        </div>
      </div>
    </div>
  );
}

function AudioTile({
  track,
  muted,
}: {
  track: Track;
  muted: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const element = audioRef.current;
    if (!element) return;

    track.attach(element);

    return () => {
      track.detach(element);
    };
  }, [track]);

  return <audio ref={audioRef} autoPlay playsInline muted={muted} />;
}

export default function LiveMeetingRoom({
  meetingId,
  serverUrl,
  token,
  language,
  onLeave,
}: Props) {
  const t = copy[language];
  const direction = language === "ar" ? "rtl" : "ltr";

  const roomRef = useRef<Room | null>(null);
  const leavingRef = useRef(false);
  const onLeaveRef = useRef(onLeave);

  const [connected, setConnected] = useState(false);
  const [connectionFailed, setConnectionFailed] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [isHost, setIsHost] = useState(false);

  const [participants, setParticipants] = useState<MediaParticipant[]>([]);
  const [avatarUrls, setAvatarUrls] = useState<Record<string, string>>({});
  const [deviceError, setDeviceError] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageText, setMessageText] = useState("");
  const [chatError, setChatError] = useState("");

  const [handRaised, setHandRaised] = useState(false);
  const [raisedHands, setRaisedHands] = useState<Record<string, boolean>>({});
  const [activeSpeakerIdentity, setActiveSpeakerIdentity] = useState("");

  const [viewMode, setViewMode] = useState<"grid" | "speaker">("grid");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);

  const [notice, setNotice] = useState("");
  const [moderationError, setModerationError] = useState("");
  const [moderating, setModerating] = useState(false);

  const [lockedMic, setLockedMic] = useState<Record<string, boolean>>({});
  const [lockedCamera, setLockedCamera] = useState<Record<string, boolean>>({});

  const chatEndRef = useRef<HTMLDivElement>(null);

  // Cache participant profile images to avoid requesting them repeatedly.
  const avatarCacheRef = useRef<Record<string, string | null>>({});

  useEffect(() => {
    onLeaveRef.current = onLeave;
  }, [onLeave]);

  const refreshParticipants = useCallback((room: Room) => {
    const nextParticipants: MediaParticipant[] = [
      room.localParticipant,
      ...room.remoteParticipants.values(),
    ].flatMap((participant): MediaParticipant[] => {
      const local = participant === room.localParticipant;
      const name = participant.name || "Participant";
      const host = isAssignedHost(participant.metadata);
      const userId = getParticipantUserId(
        participant.identity,
        participant.metadata
      );
      const avatarUrl = getParticipantAvatarUrl(participant.metadata);

      const audioPublications = [
        ...participant.audioTrackPublications.values(),
      ];

      const microphonePublications = audioPublications.filter(
        (publication) =>
          publication.source === Track.Source.Microphone
      );

      const micMuted =
        microphonePublications.length === 0 ||
        microphonePublications.every(
          (publication) => publication.isMuted || !publication.track
        );

      const cameraPublications = [
        ...participant.videoTrackPublications.values(),
      ].filter(
        (publication) =>
          publication.source === Track.Source.Camera
      );

      const cameraOn = cameraPublications.some(
        (publication) =>
          Boolean(publication.track) && !publication.isMuted
      );

      const videos = [
        ...participant.videoTrackPublications.values(),
      ]
        .filter(
          (publication) =>
            publication.track &&
            publication.source !== Track.Source.ScreenShareAudio
        )
        .map((publication) => ({
          id: `${participant.identity}-${publication.trackSid}`,
          identity: participant.identity,
          userId,
          name,
          track: publication.track,
          avatarUrl,
          local,
          host,
          micMuted,
          cameraOn,
        }));

      const audios = local
        ? []
        : audioPublications
            .filter((publication) => publication.track)
            .map((publication) => ({
              id: `${participant.identity}-${publication.trackSid}`,
              identity: participant.identity,
              track: publication.track!,
            }));

      const tiles = videos.length
        ? videos
        : [
            {
              id: `${participant.identity}-participant`,
              identity: participant.identity,
              userId,
              name,
              track: undefined,
              avatarUrl,
              local,
              host,
              micMuted,
              cameraOn,
            },
          ];

      return [
        ...tiles.map((video) => ({
          ...video,
          audio: undefined,
        })),
        ...audios.map((audio) => ({
          id: audio.id,
          identity: audio.identity,
          userId,
          name,
          track: undefined,
          avatarUrl,
          local: false,
          audio: audio.track,
          host,
          micMuted,
          cameraOn,
        })),
      ];
    });

    setParticipants(nextParticipants);
  }, []);

  // Load profile pictures for participants as a fallback.
  const participantUserIds = [
    ...new Set(
      participants
        .map((participant) => participant.userId)
        .filter(isValidUserId)
    ),
  ];

  const participantUserIdsKey = participantUserIds.join("|");

  useEffect(() => {
    let active = true;

    const loadAvatars = async () => {
      const currentUserIds = participantUserIdsKey
        ? participantUserIdsKey.split("|")
        : [];

      const missingUserIds = currentUserIds.filter(
        (userId) => !(userId in avatarCacheRef.current)
      );

      if (missingUserIds.length === 0) return;

      try {
        const { data: profiles, error } = await supabase
          .from("profiles")
          .select("id, avatar_url")
          .in("id", missingUserIds);

        if (error) {
          console.error("PULSE MEETING AVATAR PROFILES ERROR:", error);
          return;
        }

        const profileById = new Map(
          (profiles ?? []).map((profile) => [
            profile.id,
            profile.avatar_url,
          ])
        );

        const resolvedAvatars = await Promise.all(
          missingUserIds.map(async (userId) => {
            const avatarPath = profileById.get(userId);

            if (!avatarPath || typeof avatarPath !== "string") {
              return [userId, null] as const;
            }

            const { data, error: storageError } = await supabase.storage
              .from("avatars")
              .createSignedUrl(avatarPath, 3600);

            if (storageError || !data?.signedUrl) {
              console.error(
                "PULSE MEETING AVATAR STORAGE ERROR:",
                storageError
              );
              return [userId, null] as const;
            }

            return [userId, data.signedUrl] as const;
          })
        );

        if (!active) return;

        const nextAvatarUrls: Record<string, string> = {};

        for (const [userId, url] of resolvedAvatars) {
          avatarCacheRef.current[userId] = url;

          if (url) {
            nextAvatarUrls[userId] = url;
          }
        }

        setAvatarUrls((current) => ({
          ...current,
          ...nextAvatarUrls,
        }));
      } catch (error) {
        console.error("PULSE MEETING AVATAR LOAD ERROR:", error);
      }
    };

    void loadAvatars();

    return () => {
      active = false;
    };
  }, [participantUserIdsKey]);

  useEffect(() => {
    let active = true;

    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
    });

    roomRef.current = room;
    leavingRef.current = false;

    const refresh = () => {
      if (active) refreshParticipants(room);
    };

    room.on(RoomEvent.Connected, () => {
      if (!active) return;

      setConnected(true);
      setConnectionFailed(false);
      setIsHost(isAssignedHost(room.localParticipant.metadata));
      setMicOn(room.localParticipant.isMicrophoneEnabled);
      setCameraOn(room.localParticipant.isCameraEnabled);
      refresh();

      void room.startAudio().catch((error) => {
        console.info("PULSE AUDIO AUTOPLAY REQUIRES USER GESTURE:", error);
      });
    });

    room.on(RoomEvent.Disconnected, () => {
      if (!active) return;

      setConnected(false);

      if (!leavingRef.current) {
        setConnectionFailed(true);
      }

      refresh();
    });

    room.on(RoomEvent.ConnectionStateChanged, (state) => {
      if (!active) return;

      setConnected(state === ConnectionState.Connected);
      refresh();
    });

    room.on(RoomEvent.ParticipantConnected, refresh);

    room.on(RoomEvent.ParticipantDisconnected, (participant) => {
      setRaisedHands((current) => {
        const next = { ...current };
        delete next[participant.identity];
        return next;
      });

      setLockedMic((current) => {
        const next = { ...current };
        delete next[participant.identity];
        return next;
      });

      setLockedCamera((current) => {
        const next = { ...current };
        delete next[participant.identity];
        return next;
      });

      refresh();
    });

    room.on(RoomEvent.TrackPublished, refresh);
    room.on(RoomEvent.TrackUnpublished, refresh);
    room.on(RoomEvent.TrackSubscribed, refresh);
    room.on(RoomEvent.TrackUnsubscribed, refresh);
    room.on(RoomEvent.TrackMuted, refresh);
    room.on(RoomEvent.TrackUnmuted, refresh);

    room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
      if (!active) return;
      setActiveSpeakerIdentity(speakers[0]?.identity ?? "");
    });

    room.on(RoomEvent.LocalTrackPublished, (publication) => {
      if (!active) return;

      if (publication.source === Track.Source.ScreenShare) {
        setScreenOn(true);
      }

      if (publication.source === Track.Source.Microphone) {
        setMicOn(true);
      }

      if (publication.source === Track.Source.Camera) {
        setCameraOn(true);
      }

      refresh();
    });

    room.on(RoomEvent.LocalTrackUnpublished, (publication) => {
      if (!active) return;

      if (publication.source === Track.Source.ScreenShare) {
        setScreenOn(false);
      }

      if (publication.source === Track.Source.Microphone) {
        setMicOn(false);
      }

      if (publication.source === Track.Source.Camera) {
        setCameraOn(false);
      }

      refresh();
    });

    room.on(RoomEvent.DataReceived, (payload, participant) => {
      if (!active || !participant) return;

      try {
        const decoded = new TextDecoder().decode(payload);
        const data = JSON.parse(decoded) as ChatData | HandMessage;

        if (participant.identity === room.localParticipant.identity) {
          return;
        }

        if (data.type === "hand") {
          setRaisedHands((current) => ({
            ...current,
            [participant.identity]: data.raised,
          }));
          return;
        }

        if (
          data.type !== "chat" ||
          typeof data.text !== "string" ||
          !data.text.trim()
        ) {
          return;
        }

        const newMessage: ChatMessage = {
          id:
            typeof data.id === "string"
              ? data.id
              : crypto.randomUUID(),
          name: participant.name || t.participants,
          text: data.text.slice(0, 1000),
          host: isAssignedHost(participant.metadata),
          local: false,
          time:
            typeof data.time === "string"
              ? data.time
              : new Date().toISOString(),
        };

        setMessages((current) => [...current, newMessage]);
      } catch (error) {
        console.error("PULSE DATA MESSAGE ERROR:", error);
      }
    });

    room.connect(serverUrl, token).catch((error) => {
      if (!active) return;

      console.error("PULSE LIVEKIT CONNECT ERROR:", error);
      setConnectionFailed(true);
    });

    return () => {
      active = false;
      room.removeAllListeners();

      if (roomRef.current === room) {
        roomRef.current = null;
      }

      void room.disconnect();
    };
  }, [serverUrl, token, t.participants, refreshParticipants]);

  const leave = useCallback(async () => {
    if (leavingRef.current) return;

    leavingRef.current = true;

    const room = roomRef.current;

    if (room) {
      await room.disconnect();
    }

    onLeaveRef.current();
  }, []);

  async function toggleMicrophone() {
    const room = roomRef.current;
    if (!room || !connected) return;

    try {
      const next = !micOn;
      await room.localParticipant.setMicrophoneEnabled(next);
      setMicOn(next);
      setDeviceError(false);
      setNotice("");
    } catch (error) {
      console.error("PULSE MICROPHONE ERROR:", error);
      setDeviceError(true);
    }
  }

  async function toggleCamera() {
    const room = roomRef.current;
    if (!room || !connected) return;

    try {
      const next = !cameraOn;
      await room.localParticipant.setCameraEnabled(next);
      setCameraOn(next);
      setDeviceError(false);
      setNotice("");
    } catch (error) {
      console.error("PULSE CAMERA ERROR:", error);
      setDeviceError(true);
    }
  }

  async function toggleScreen() {
    const room = roomRef.current;
    if (!room || !connected) return;

    try {
      const next = !screenOn;
      await room.localParticipant.setScreenShareEnabled(next);
      setScreenOn(next);
      setDeviceError(false);
    } catch (error) {
      console.error("PULSE SCREEN SHARE ERROR:", error);
      setDeviceError(true);
    }
  }

  function toggleDeafen() {
    setDeafened((current) => !current);
  }

  async function toggleRaiseHand() {
    const room = roomRef.current;
    if (!room || !connected) return;

    const next = !handRaised;

    try {
      const payload = new TextEncoder().encode(
        JSON.stringify({
          type: "hand",
          raised: next,
        } satisfies HandMessage)
      );

      await room.localParticipant.publishData(payload, {
        reliable: true,
        topic: "pulse-hand",
      });

      setHandRaised(next);
      setRaisedHands((current) => ({
        ...current,
        [room.localParticipant.identity]: next,
      }));
    } catch (error) {
      console.error("PULSE RAISE HAND ERROR:", error);
    }
  }

  async function moderate(
    action: ModerationAction,
    targetIdentity?: string
  ) {
    if (!isHost || moderating) return;

    if (action !== "mute-all" && !targetIdentity) return;

    setModerating(true);
    setModerationError("");
    setNotice("");

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        throw new Error("Session expired.");
      }

      const response = await fetch("/api/meetings/moderation", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          meetingId,
          action,
          ...(targetIdentity ? { targetIdentity } : {}),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof result.error === "string"
            ? result.error
            : t.moderationError
        );
      }

      if (targetIdentity) {
        if (action === "lock-mic") {
          setLockedMic((current) => ({
            ...current,
            [targetIdentity]: true,
          }));
        }

        if (action === "unlock-mic") {
          setLockedMic((current) => ({
            ...current,
            [targetIdentity]: false,
          }));
        }

        if (action === "lock-camera") {
          setLockedCamera((current) => ({
            ...current,
            [targetIdentity]: true,
          }));
        }

        if (action === "unlock-camera") {
          setLockedCamera((current) => ({
            ...current,
            [targetIdentity]: false,
          }));
        }
      }

      switch (action) {
        case "mute-all":
          setNotice(t.muteAllSuccess);
          break;
        case "mute-one":
          setNotice(t.muteSuccess);
          break;
        case "lock-mic":
        case "lock-camera":
          setNotice(t.lockSuccess);
          break;
        case "unlock-mic":
        case "unlock-camera":
          setNotice(t.unlockSuccess);
          break;
        case "remove":
          setNotice(t.removeSuccess);
          break;
      }

      const room = roomRef.current;
      if (room) refreshParticipants(room);
    } catch (error) {
      console.error("PULSE MODERATION ERROR:", error);
      setModerationError(
        error instanceof Error ? error.message : t.moderationError
      );
    } finally {
      setModerating(false);
    }
  }

  async function copyMeetingLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNotice(t.copied);
    } catch (error) {
      console.error("PULSE COPY LINK ERROR:", error);
      setNotice("Could not copy link.");
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const room = roomRef.current;
    const text = messageText.trim();

    if (!room || !connected || !text) return;

    setChatError("");

    const message: ChatMessage = {
      id: crypto.randomUUID(),
      name: room.localParticipant.name || t.you,
      text: text.slice(0, 1000),
      host: isAssignedHost(room.localParticipant.metadata),
      local: true,
      time: new Date().toISOString(),
    };

    try {
      const payload = new TextEncoder().encode(
        JSON.stringify({
          type: "chat",
          id: message.id,
          text: message.text,
          time: message.time,
        })
      );

      await room.localParticipant.publishData(payload, {
        reliable: true,
        topic: "pulse-chat",
      });

      setMessages((current) => [...current, message]);
      setMessageText("");
    } catch (error) {
      console.error("PULSE CHAT SEND ERROR:", error);
      setChatError("Message not sent. Please try again.");
    }
  }

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages]);

  const visibleParticipants = participants.filter(
    (participant) => !participant.audio
  );

  const audioParticipants = participants.filter(
    (participant) => participant.audio
  );

  const participantList = visibleParticipants.filter(
    (participant, index, all) =>
      all.findIndex((item) => item.identity === participant.identity) === index
  );

  const orderedParticipants =
    viewMode === "speaker" && activeSpeakerIdentity
      ? [...visibleParticipants].sort((a, b) => {
          if (a.identity === activeSpeakerIdentity) return -1;
          if (b.identity === activeSpeakerIdentity) return 1;
          return 0;
        })
      : visibleParticipants;

  return (
    <section
      dir={direction}
      aria-label={t.media}
      className="flex h-[100dvh] min-h-[100dvh] w-full flex-col overflow-hidden bg-[#0b1222] text-white"
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold">{t.media}</h2>
            {isHost && (
              <span className="rounded-md bg-amber-400 px-2 py-1 text-[10px] font-bold text-black">
                {t.host}
              </span>
            )}
          </div>

          <p className="mt-1 text-xs text-slate-400">
            {connected
              ? `${participantList.length} ${t.online}`
              : t.connect}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              connected ? "bg-emerald-400" : "bg-amber-400"
            }`}
          />

          <span className="text-xs text-slate-300">
            {connected ? t.online : t.connect}
          </span>

          <button
            type="button"
            onClick={() => {
              setParticipantsOpen((current) => !current);
              setInfoOpen(false);
              setSettingsOpen(false);
            }}
            aria-expanded={participantsOpen}
            aria-label={t.participants}
            title={t.participants}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition ${
              participantsOpen
                ? "bg-indigo-600 text-white"
                : "bg-white/10 hover:bg-white/15"
            }`}
          >
            <span>👥</span>
            <span>{t.participants}</span>
            <span className="rounded-full bg-black/20 px-2 py-0.5 text-xs">
              {participantList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setInfoOpen((current) => !current);
              setSettingsOpen(false);
              setParticipantsOpen(false);
            }}
            className="rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/15"
            title={t.meetingInfo}
          >
            ℹ️
          </button>

          <button
            type="button"
            onClick={() => {
              setSettingsOpen((current) => !current);
              setInfoOpen(false);
              setParticipantsOpen(false);
            }}
            className="rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/15"
            title={t.settings}
          >
            ⚙️
          </button>
        </div>
      </header>

      {participantsOpen && (
        <>
          <button
            type="button"
            aria-label={t.close}
            onClick={() => setParticipantsOpen(false)}
            className="fixed inset-0 z-40 cursor-default bg-black/60 backdrop-blur-[2px]"
          />

          <aside
            role="dialog"
            aria-modal="true"
            aria-label={t.participantList}
            className="fixed inset-y-0 end-0 z-50 flex w-[min(430px,94vw)] flex-col border-s border-white/10 bg-[#111c32] shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <h3 className="text-base font-bold">
                  {t.participantList}
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  {participantList.length} {t.online}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setParticipantsOpen(false)}
                aria-label={t.close}
                className="rounded-lg bg-white/10 px-3 py-2 text-slate-200 hover:bg-white/20"
              >
                ✕
              </button>
            </div>

            {isHost && (
              <p className="border-b border-white/10 px-4 py-3 text-xs text-amber-200/80">
                {t.hostOnly}
              </p>
            )}

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
              {participantList.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">
                  {t.noParticipants}
                </p>
              ) : (
                participantList.map((participant) => {
                  const micIsLocked =
                    lockedMic[participant.identity] === true;
                  const cameraIsLocked =
                    lockedCamera[participant.identity] === true;
                  const avatarUrl =
                    participant.avatarUrl ||
                    avatarUrls[participant.userId];

                  return (
                    <div
                      key={participant.identity}
                      className="rounded-xl border border-white/10 bg-white/[0.04] p-3 transition hover:bg-white/[0.07]"
                    >
                      <div className="flex items-start gap-3">
                        {avatarUrl ? (
                          <Image
                            src={avatarUrl}
                            alt={participant.name}
                            width={40}
                            height={40}
                            unoptimized
                            className="h-10 w-10 shrink-0 rounded-full border border-white/10 object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-sm font-bold text-indigo-200">
                            {participant.name.slice(0, 1).toUpperCase()}
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="max-w-full truncate text-sm font-semibold text-white">
                              {participant.name}
                              {participant.local ? ` (${t.you})` : ""}
                            </span>

                            {participant.host && (
                              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-bold text-black">
                                {t.host}
                              </span>
                            )}

                            {raisedHands[participant.identity] && (
                              <span title={t.handRaised}>✋</span>
                            )}
                          </div>

                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs">
                                {participant.micMuted ? "🔇" : "🎙️"}
                              </span>
                              <span
                                className={`text-[11px] ${
                                  participant.micMuted
                                    ? "text-slate-400"
                                    : "text-emerald-300"
                                }`}
                              >
                                {participant.micMuted ? t.muted : t.unmuted}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <span className="text-xs">
                                {participant.cameraOn ? "📷" : "🚫"}
                              </span>
                              <span
                                className={`text-[11px] ${
                                  participant.cameraOn
                                    ? "text-emerald-300"
                                    : "text-slate-400"
                                }`}
                              >
                                {participant.cameraOn
                                  ? t.cameraOn
                                  : t.cameraOff}
                              </span>
                            </div>
                          </div>

                          {isHost && !participant.local && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={moderating}
                                onClick={() =>
                                  void moderate(
                                    "mute-one",
                                    participant.identity
                                  )
                                }
                                title={t.muteOne}
                                className="rounded-lg bg-red-500/15 px-3 py-2 text-xs text-red-200 transition hover:bg-red-500/30 disabled:opacity-40"
                              >
                                🔇 {t.muteOne}
                              </button>

                              <button
                                type="button"
                                disabled={moderating}
                                onClick={() =>
                                  void moderate(
                                    micIsLocked ? "unlock-mic" : "lock-mic",
                                    participant.identity
                                  )
                                }
                                title={micIsLocked ? t.unlockMic : t.lockMic}
                                className={`rounded-lg px-3 py-2 text-xs transition disabled:opacity-40 ${
                                  micIsLocked
                                    ? "bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                                    : "bg-white/10 text-slate-200 hover:bg-white/15"
                                }`}
                              >
                                🎙️ {micIsLocked ? "🔓" : "🔒"}{" "}
                                {micIsLocked ? t.unlockMic : t.lockMic}
                              </button>

                              <button
                                type="button"
                                disabled={moderating}
                                onClick={() =>
                                  void moderate(
                                    cameraIsLocked
                                      ? "unlock-camera"
                                      : "lock-camera",
                                    participant.identity
                                  )
                                }
                                title={
                                  cameraIsLocked
                                    ? t.unlockCamera
                                    : t.lockCamera
                                }
                                className={`rounded-lg px-3 py-2 text-xs transition disabled:opacity-40 ${
                                  cameraIsLocked
                                    ? "bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                                    : "bg-white/10 text-slate-200 hover:bg-white/15"
                                }`}
                              >
                                📷 {cameraIsLocked ? "🔓" : "🔒"}{" "}
                                {cameraIsLocked
                                  ? t.unlockCamera
                                  : t.lockCamera}
                              </button>

                              <button
                                type="button"
                                disabled={moderating}
                                onClick={() => {
                                  if (window.confirm(t.confirmRemove)) {
                                    void moderate(
                                      "remove",
                                      participant.identity
                                    );
                                  }
                                }}
                                title={t.remove}
                                className="rounded-lg bg-red-600/20 px-3 py-2 text-xs text-red-200 transition hover:bg-red-600/40 disabled:opacity-40"
                              >
                                ✕ {t.remove}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {isHost && (
              <div className="shrink-0 border-t border-white/10 p-3">
                <button
                  type="button"
                  disabled={
                    moderating ||
                    participantList.filter((participant) => !participant.local)
                      .length === 0
                  }
                  onClick={() => void moderate("mute-all")}
                  className="w-full rounded-xl bg-red-500/15 px-4 py-3 text-sm font-semibold text-red-200 transition hover:bg-red-500/25 disabled:opacity-40"
                >
                  🔇 {t.muteAll}
                </button>
              </div>
            )}
          </aside>
        </>
      )}

      {infoOpen && (
        <div className="absolute end-4 top-16 z-30 w-[min(340px,calc(100vw-2rem))] rounded-xl border border-white/10 bg-[#17233b] p-4 shadow-2xl">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold">{t.meetingInfo}</h3>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              className="rounded-lg px-2 py-1 text-slate-300 hover:bg-white/10"
            >
              ✕
            </button>
          </div>

          <p className="mt-3 break-all text-xs text-slate-400">
            {t.meetingId}: {meetingId}
          </p>

          <button
            type="button"
            onClick={() => void copyMeetingLink()}
            className="mt-4 w-full rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-semibold hover:bg-indigo-500"
          >
            🔗 {t.copyLink}
          </button>
        </div>
      )}

      {settingsOpen && (
        <div className="absolute end-4 top-16 z-30 w-[min(340px,calc(100vw-2rem))] rounded-xl border border-white/10 bg-[#17233b] p-4 shadow-2xl">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold">{t.settingsTitle}</h3>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="rounded-lg px-2 py-1 text-slate-300 hover:bg-white/10"
            >
              ✕
            </button>
          </div>

          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span>{t.microphoneStatus}</span>
              <span className={micOn ? "text-emerald-300" : "text-slate-400"}>
                {micOn ? t.on : t.off}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span>{t.cameraStatus}</span>
              <span className={cameraOn ? "text-emerald-300" : "text-slate-400"}>
                {cameraOn ? t.on : t.off}
              </span>
            </div>

            <div className="border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => void toggleMicrophone()}
                disabled={!connected}
                className="w-full rounded-lg bg-white/10 px-3 py-2 hover:bg-white/15 disabled:opacity-40"
              >
                🎙️ {micOn ? t.disable : t.enable} {t.mic}
              </button>

              <button
                type="button"
                onClick={() => void toggleCamera()}
                disabled={!connected}
                className="mt-2 w-full rounded-lg bg-white/10 px-3 py-2 hover:bg-white/15 disabled:opacity-40"
              >
                📷 {cameraOn ? t.disable : t.enable} {t.camera}
              </button>
            </div>
          </div>
        </div>
      )}

      {connectionFailed && (
        <div
          role="alert"
          className="m-4 shrink-0 rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-200"
        >
          {t.failed}
        </div>
      )}

      {deviceError && (
        <div
          role="alert"
          className="m-4 shrink-0 rounded-xl border border-amber-400/20 bg-amber-500/10 p-3 text-sm text-amber-200"
        >
          {t.permission}
        </div>
      )}

      {(moderationError || notice) && (
        <div
          role="status"
          className={`mx-4 mt-2 shrink-0 rounded-lg p-2 text-sm ${
            moderationError
              ? "bg-red-500/10 text-red-200"
              : "bg-emerald-500/10 text-emerald-200"
          }`}
        >
          {moderationError || notice}
        </div>
      )}

      {!connected && !connectionFailed && (
        <div className="flex flex-1 flex-col items-center justify-center p-10 text-center text-sm text-slate-300">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-indigo-400" />
          {t.connect}
        </div>
      )}

      {connected && (
        <>
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-h-0 min-w-0 overflow-y-auto p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold">{t.participants}</h3>
                  <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-slate-300">
                    {participantList.length}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    aria-pressed={viewMode === "grid"}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                      viewMode === "grid"
                        ? "bg-indigo-600 text-white"
                        : "bg-white/10 text-slate-200"
                    }`}
                  >
                    ▦ {t.grid}
                  </button>

                  <button
                    type="button"
                    onClick={() => setViewMode("speaker")}
                    aria-pressed={viewMode === "speaker"}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                      viewMode === "speaker"
                        ? "bg-indigo-600 text-white"
                        : "bg-white/10 text-slate-200"
                    }`}
                  >
                    ▣ {t.speaker}
                  </button>

                  {isHost && (
                    <button
                      type="button"
                      disabled={moderating}
                      onClick={() => void moderate("mute-all")}
                      className="rounded-lg bg-red-500/20 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/30 disabled:opacity-50"
                    >
                      🔇 {t.muteAll}
                    </button>
                  )}
                </div>
              </div>

              {orderedParticipants.length > 0 ? (
                <div
                  className={
                    viewMode === "grid"
                      ? "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
                      : "grid grid-cols-1 gap-3"
                  }
                >
                  {orderedParticipants.map((participant) => (
                    <MediaTile
                      key={participant.id}
                      participant={participant}
                      hostLabel={t.host}
                      handRaised={Boolean(raisedHands[participant.identity])}
                      activeSpeaker={
                        participant.identity === activeSpeakerIdentity
                      }
                      deafened={deafened}
                      avatarUrl={
                        participant.avatarUrl ||
                        avatarUrls[participant.userId]
                      }
                    />
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-400">
                  {t.noVideo}
                </p>
              )}

              {audioParticipants.map((participant) =>
                participant.audio ? (
                  <AudioTile
                    key={participant.id}
                    track={participant.audio}
                    muted={deafened}
                  />
                ) : null
              )}
            </div>

            <aside className="flex min-h-0 flex-col overflow-hidden border-t border-white/10 bg-[#101a2e] lg:border-l lg:border-t-0">
              <div className="shrink-0 border-b border-white/10 px-4 py-4">
                <h3 className="font-semibold">{t.chat}</h3>
                <p className="mt-1 text-xs text-slate-400">
                  {messages.length} {t.messages}
                </p>
              </div>

              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                {messages.length === 0 && (
                  <p className="py-8 text-center text-sm text-slate-500">
                    {t.emptyChat}
                  </p>
                )}

                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${
                      message.local ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[90%] rounded-xl px-3 py-2 ${
                        message.local ? "bg-indigo-600/30" : "bg-white/5"
                      }`}
                    >
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-200">
                          {message.local ? t.you : message.name}
                        </span>

                        {message.host && (
                          <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-bold text-black">
                            {t.host}
                          </span>
                        )}
                      </div>

                      <p className="whitespace-pre-wrap break-words text-sm text-white">
                        {message.text}
                      </p>

                      <p className="mt-1 text-right text-[10px] text-slate-400">
                        {new Date(message.time).toLocaleTimeString(
                          language === "ar"
                            ? "ar"
                            : language === "fr"
                              ? "fr"
                              : "en",
                          { hour: "2-digit", minute: "2-digit" }
                        )}
                      </p>
                    </div>
                  </div>
                ))}

                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={sendMessage}
                className="shrink-0 border-t border-white/10 p-3"
              >
                {chatError && (
                  <p className="mb-2 text-xs text-red-300">{chatError}</p>
                )}

                <div className="flex gap-2">
                  <input
                    value={messageText}
                    onChange={(event) => setMessageText(event.target.value)}
                    placeholder={t.message}
                    maxLength={1000}
                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#080d1c] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-indigo-400"
                  />

                  <button
                    type="submit"
                    disabled={!messageText.trim() || !connected}
                    className="rounded-lg bg-indigo-600 px-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {t.send}
                  </button>
                </div>
              </form>
            </aside>
          </div>

          <footer className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-t border-white/10 bg-[#101a2e] p-3 sm:p-4">
            <button
              type="button"
              onClick={() => void toggleMicrophone()}
              aria-pressed={micOn}
              className={`min-h-11 rounded-xl px-3 text-sm font-semibold transition ${
                micOn
                  ? "bg-emerald-500/20 text-emerald-200"
                  : "bg-white/10 text-white hover:bg-white/15"
              }`}
            >
              {micOn ? "🎙️" : "🔇"} {micOn ? t.disable : t.enable} {t.mic}
            </button>

            <button
              type="button"
              onClick={() => void toggleCamera()}
              aria-pressed={cameraOn}
              className={`min-h-11 rounded-xl px-3 text-sm font-semibold transition ${
                cameraOn
                  ? "bg-emerald-500/20 text-emerald-200"
                  : "bg-white/10 text-white hover:bg-white/15"
              }`}
            >
              {cameraOn ? "📹" : "📷"} {cameraOn ? t.disable : t.enable} {t.camera}
            </button>

            <button
              type="button"
              onClick={() => void toggleScreen()}
              aria-pressed={screenOn}
              className="min-h-11 rounded-xl bg-white/10 px-3 text-sm font-semibold transition hover:bg-white/15"
            >
              🖥️ {screenOn ? t.stopShare : t.share}
            </button>

            <button
              type="button"
              onClick={toggleDeafen}
              aria-pressed={deafened}
              className={`min-h-11 rounded-xl px-3 text-sm font-semibold transition ${
                deafened
                  ? "bg-amber-500/20 text-amber-200"
                  : "bg-white/10 text-white hover:bg-white/15"
              }`}
            >
              {deafened ? "🔇" : "🔊"} {deafened ? t.undeafen : t.deafen}
            </button>

            <button
              type="button"
              onClick={() => void toggleRaiseHand()}
              aria-pressed={handRaised}
              className={`min-h-11 rounded-xl px-3 text-sm font-semibold transition ${
                handRaised
                  ? "bg-amber-500/20 text-amber-200"
                  : "bg-white/10 text-white hover:bg-white/15"
              }`}
            >
              ✋ {handRaised ? t.lower : t.raise}
            </button>

            <button
              type="button"
              onClick={() => void leave()}
              className="min-h-11 rounded-xl bg-red-500 px-5 text-sm font-bold text-white transition hover:bg-red-400"
            >
              {t.leave}
            </button>
          </footer>
        </>
      )}
    </section>
  );
}
