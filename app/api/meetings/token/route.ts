
import { AccessToken, TrackSource } from "livekit-server-sdk";
import { createClient } from "@supabase/supabase-js";

const noStoreHeaders = { "Cache-Control": "no-store" };

const unauthorized = () =>
  Response.json({ error: "Unauthorized" }, { status: 401, headers: noStoreHeaders });

const unavailable = () =>
  Response.json(
    { error: "Meeting media is unavailable" },
    { status: 503, headers: noStoreHeaders }
  );

const cannotJoin = () =>
  Response.json(
    { error: "You cannot join this meeting" },
    { status: 403, headers: noStoreHeaders }
  );

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+(.+)$/i.exec(authorization)?.[1];

  if (!bearer) return unauthorized();

  let meetingId: string;

  try {
    const payload: unknown = await request.json();
    meetingId =
      typeof payload === "object" && payload !== null && "meetingId" in payload
        ? String(payload.meetingId)
        : "";
  } catch {
    return Response.json(
      { error: "Invalid request" },
      { status: 400, headers: noStoreHeaders }
    );
  }

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      meetingId
    )
  ) {
    return Response.json(
      { error: "Invalid request" },
      { status: 400, headers: noStoreHeaders }
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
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
    console.error("PULSE meeting token configuration is incomplete");
    return unavailable();
  }

  const scopedClient = createClient(supabaseUrl, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: { Authorization: `Bearer ${bearer}` },
    },
  });

  const { data: authData, error: authError } =
    await scopedClient.auth.getUser(bearer);

  if (authError || !authData.user) return unauthorized();

  const { data: contextRows, error: contextError } =
    await scopedClient.rpc("get_meeting_media_context", {
      target_meeting_id: meetingId,
    });

  if (contextError) {
    console.error("PULSE get_meeting_media_context failed:", {
      code: contextError.code,
      message: contextError.message,
      details: contextError.details,
      hint: contextError.hint,
    });
    return unavailable();
  }

  const context = Array.isArray(contextRows)
    ? (contextRows[0] as
        | {
            room_name?: string;
            is_teacher?: boolean;
            is_host?: boolean;
          }
        | undefined)
    : undefined;

  if (
    !context?.room_name ||
    typeof context.is_teacher !== "boolean" ||
    typeof context.is_host !== "boolean"
  ) {
    return cannotJoin();
  }

  const { data: attendance, error: attendanceError } =
    await scopedClient.rpc("record_meeting_join", {
      target_meeting_id: meetingId,
    });

  if (attendanceError) {
    console.error("PULSE record_meeting_join failed:", {
      code: attendanceError.code,
      message: attendanceError.message,
      details: attendanceError.details,
      hint: attendanceError.hint,
    });
    return unavailable();
  }

  if (attendance !== true) return cannotJoin();

  try {
    const mediaLocks = { micLocked: false, cameraLocked: false };

    const allowedSources: TrackSource[] = [
      TrackSource.MICROPHONE,
      TrackSource.CAMERA,
      TrackSource.SCREEN_SHARE,
      TrackSource.SCREEN_SHARE_AUDIO,
    ];

    // Read only the authenticated participant's own avatar.
    let avatarUrl: string | null = null;

    const { data: profile, error: profileError } = await scopedClient
      .from("profiles")
      .select("avatar_url")
      .eq("id", authData.user.id)
      .maybeSingle();

    if (profileError) {
      console.error("PULSE MEETING OWN AVATAR ERROR:", profileError);
    } else if (
      typeof profile?.avatar_url === "string" &&
      profile.avatar_url.trim()
    ) {
      const { data: avatarData, error: avatarError } =
        await scopedClient.storage
          .from("avatars")
          .createSignedUrl(profile.avatar_url, 43200);

      if (avatarError || !avatarData?.signedUrl) {
        console.error("PULSE MEETING AVATAR SIGN ERROR:", avatarError);
      } else {
        avatarUrl = avatarData.signedUrl;
      }
    }

    const token = new AccessToken(livekitApiKey, livekitApiSecret, {
      identity: authData.user.id,
      name: context.is_teacher ? "Teacher" : "Student",
      metadata: JSON.stringify({
        userId: authData.user.id,
        isHost: context.is_host,
        avatarUrl,
      }),
      ttl: "5m",
    });

    token.addGrant({
      roomJoin: true,
      room: context.room_name,
      canPublishSources: allowedSources,
      canSubscribe: true,
      canPublishData: true,
    });

    const jwt = await token.toJwt();

    return Response.json(
      {
        serverUrl: livekitUrl,
        token: jwt,
        isHost: context.is_host,
        mediaLocks,
      },
      { headers: { "Cache-Control": "no-store, private" } }
    );
  } catch (error) {
    console.error("PULSE LiveKit token creation failed:", error);

    await scopedClient.rpc("record_meeting_leave", {
      target_meeting_id: meetingId,
    });

    return unavailable();
  }
}
