
import {
  RoomServiceClient,
  TrackSource,
} from "livekit-server-sdk";
import { createClient } from "@supabase/supabase-js";

const unauthorized = () =>
  Response.json(
    { error: "Unauthorized" },
    { status: 401, headers: { "Cache-Control": "no-store" } }
  );

const unavailable = () =>
  Response.json(
    { error: "Meeting moderation is unavailable" },
    { status: 503, headers: { "Cache-Control": "no-store" } }
  );

const invalidRequest = () =>
  Response.json(
    { error: "Invalid request" },
    { status: 400, headers: { "Cache-Control": "no-store" } }
  );

const forbidden = () =>
  Response.json(
    { error: "Only the assigned Host can moderate this meeting" },
    { status: 403, headers: { "Cache-Control": "no-store" } }
  );

const validActions = [
  "mute-one",
  "mute-all",
  "lock-mic",
  "unlock-mic",
  "lock-camera",
  "unlock-camera",
  "remove",
] as const;

type ModerationAction = (typeof validActions)[number];

const allMediaSources = [
  TrackSource.MICROPHONE,
  TrackSource.CAMERA,
  TrackSource.SCREEN_SHARE,
  TrackSource.SCREEN_SHARE_AUDIO,
];

const noStore = {
  headers: { "Cache-Control": "no-store" },
};

const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+(.+)$/i.exec(authorization)?.[1];

  if (!bearer) return unauthorized();

  let meetingId = "";
  let action = "";
  let targetIdentity = "";

  try {
    const payload: unknown = await request.json();

    if (typeof payload !== "object" || payload === null) {
      return invalidRequest();
    }

    const body = payload as Record<string, unknown>;

    meetingId =
      typeof body.meetingId === "string" ? body.meetingId : "";

    action =
      typeof body.action === "string" ? body.action : "";

    targetIdentity =
      typeof body.targetIdentity === "string"
        ? body.targetIdentity
        : "";
  } catch {
    return invalidRequest();
  }

  if (
    !isUuid(meetingId) ||
    !validActions.includes(action as ModerationAction)
  ) {
    return invalidRequest();
  }

  const moderationAction = action as ModerationAction;

  if (
    moderationAction !== "mute-all" &&
    (!targetIdentity || targetIdentity.length > 256)
  ) {
    return invalidRequest();
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  const livekitUrl = process.env.LIVEKIT_URL;
  const livekitApiKey = process.env.LIVEKIT_API_KEY;
  const livekitApiSecret = process.env.LIVEKIT_API_SECRET;

  if (
    !supabaseUrl ||
    !publishableKey ||
    !livekitUrl ||
    !livekitApiKey ||
    !livekitApiSecret
  ) {
    return unavailable();
  }

  const scopedClient = createClient(supabaseUrl, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${bearer}`,
      },
    },
  });

  const { data: authData, error: authError } =
    await scopedClient.auth.getUser(bearer);

  if (authError || !authData.user) {
    return unauthorized();
  }

  // Verify the actual Host assignment in the database.
  const { data: contextRows, error: contextError } =
    await scopedClient.rpc("get_meeting_media_context", {
      target_meeting_id: meetingId,
    });

  const context = Array.isArray(contextRows)
    ? (contextRows[0] as
        | {
            room_name?: string;
            is_host?: boolean;
          }
        | undefined)
    : undefined;

  if (
    contextError ||
    !context?.room_name ||
    typeof context.is_host !== "boolean"
  ) {
    return Response.json(
      { error: "You cannot access this meeting" },
      {
        status: 403,
        ...noStore,
      }
    );
  }

  if (context.is_host !== true) {
    return forbidden();
  }

  if (targetIdentity === authData.user.id) {
    return Response.json(
      { error: "You cannot moderate yourself" },
      {
        status: 400,
        ...noStore,
      }
    );
  }

  try {
    const httpUrl = livekitUrl
      .replace(/^wss:/i, "https:")
      .replace(/^ws:/i, "http:");

    const roomService = new RoomServiceClient(
      httpUrl,
      livekitApiKey,
      livekitApiSecret
    );

    const participants = await roomService.listParticipants(
      context.room_name
    );

    // Mute all microphones, excluding the Host.
    if (moderationAction === "mute-all") {
      const targets = participants.filter(
        (participant) =>
          participant.identity !== authData.user.id
      );

      const operations = targets.flatMap((participant) =>
        (participant.tracks ?? [])
          .filter(
            (track) =>
              track.source === TrackSource.MICROPHONE &&
              Boolean(track.sid)
          )
          .map((track) =>
            roomService.mutePublishedTrack(
              context.room_name!,
              participant.identity,
              track.sid,
              true
            )
          )
      );

      await Promise.all(operations);

      return Response.json(
        {
          success: true,
          action: moderationAction,
          mutedTracks: operations.length,
        },
        noStore
      );
    }

    const target = participants.find(
      (participant) =>
        participant.identity === targetIdentity
    );

    if (!target) {
      return Response.json(
        { error: "Participant not found" },
        {
          status: 404,
          ...noStore,
        }
      );
    }

    // Mute only the participant's microphone.
    if (moderationAction === "mute-one") {
      const microphoneTracks = (target.tracks ?? []).filter(
        (track) =>
          track.source === TrackSource.MICROPHONE &&
          Boolean(track.sid)
      );

      await Promise.all(
        microphoneTracks.map((track) =>
          roomService.mutePublishedTrack(
            context.room_name!,
            target.identity,
            track.sid,
            true
          )
        )
      );

      return Response.json(
        {
          success: true,
          action: moderationAction,
          mutedTracks: microphoneTracks.length,
        },
        noStore
      );
    }

    // Remove participant from the meeting.
    if (moderationAction === "remove") {
      await roomService.removeParticipant(
        context.room_name,
        target.identity
      );

      return Response.json(
        {
          success: true,
          action: moderationAction,
        },
        noStore
      );
    }

    // Lock/unlock microphone or camera.
    const isMicAction =
      moderationAction === "lock-mic" ||
      moderationAction === "unlock-mic";

    const media = isMicAction ? "mic" : "camera";

    const source = isMicAction
      ? TrackSource.MICROPHONE
      : TrackSource.CAMERA;

    const shouldLock =
      moderationAction === "lock-mic" ||
      moderationAction === "lock-camera";

    // Ensure the LiveKit identity is a valid Supabase user ID.
    if (!isUuid(target.identity)) {
      return invalidRequest();
    }

    // Persist the lock before changing LiveKit permissions.
    // This makes the restriction survive participant reconnection.
    const { data: lockSaved, error: lockSaveError } =
      await scopedClient.rpc("set_meeting_participant_lock", {
        target_meeting_id: meetingId,
        target_user_id: target.identity,
        target_media: media,
        target_locked: shouldLock,
      });

    if (lockSaveError || lockSaved !== true) {
      console.error(
        "PULSE participant lock persistence error:",
        lockSaveError
      );

      return Response.json(
        { error: "Could not save participant media lock" },
        {
          status: 502,
          ...noStore,
        }
      );
    }

    // Preserve other restrictions and screen sharing.
    // An empty explicit list is treated as unrestricted here.
    const currentSources =
      target.permission?.canPublishSources;

    const allowedSources = currentSources?.length
      ? [...currentSources]
      : [...allMediaSources];

    const nextSources = shouldLock
      ? allowedSources.filter((item) => item !== source)
      : allowedSources.includes(source)
        ? allowedSources
        : [...allowedSources, source];

    await roomService.updateParticipant(
      context.room_name,
      target.identity,
      {
        permission: {
          canPublishSources: nextSources,
        },
      }
    );

    return Response.json(
      {
        success: true,
        action: moderationAction,
        persisted: true,
      },
      noStore
    );
  } catch (error) {
    console.error("PULSE MODERATION ERROR:", error);

    return Response.json(
      { error: "Could not moderate participants" },
      {
        status: 502,
        ...noStore,
      }
    );
  }
}
