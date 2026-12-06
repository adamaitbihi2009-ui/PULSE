import { RoomServiceClient } from "livekit-server-sdk";
import { createClient } from "@supabase/supabase-js";

const respond = (body: Record<string, string>, status: number) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store, private" } });

export async function POST(request: Request) {
  const bearer = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!bearer) return respond({ error: "Unauthorized" }, 401);

  let meetingId = "";
  let nextStatus = "";
  try {
    const payload: unknown = await request.json();
    if (typeof payload === "object" && payload !== null && "meetingId" in payload && "status" in payload) {
      meetingId = String(payload.meetingId);
      nextStatus = String(payload.status);
    }
  } catch {
    return respond({ error: "Invalid request" }, 400);
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(meetingId)
      || !["live", "ended", "cancelled"].includes(nextStatus)) {
    return respond({ error: "Invalid request" }, 400);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const livekitUrl = process.env.LIVEKIT_URL;
  const livekitApiKey = process.env.LIVEKIT_API_KEY;
  const livekitApiSecret = process.env.LIVEKIT_API_SECRET;
  if (!supabaseUrl || !publishableKey) return respond({ error: "Meeting service is unavailable" }, 503);
  if (["ended", "cancelled"].includes(nextStatus) && (!livekitUrl || !livekitApiKey || !livekitApiSecret)) {
    return respond({ error: "Meeting service is unavailable" }, 503);
  }

  const scopedClient = createClient(supabaseUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${bearer}` } },
  });
  const { data: authData, error: authError } = await scopedClient.auth.getUser(bearer);
  if (authError || !authData.user) return respond({ error: "Unauthorized" }, 401);

  const { data: roomName, error: statusError } = await scopedClient.rpc("set_meeting_status", {
    target_meeting_id: meetingId,
    target_status: nextStatus,
  });
  if (statusError || typeof roomName !== "string") return respond({ error: "Meeting status could not be changed" }, 403);

  if (["ended", "cancelled"].includes(nextStatus)) {
    try {
      const rooms = new RoomServiceClient(livekitUrl!, livekitApiKey!, livekitApiSecret!);
      const activeRooms = await rooms.listRooms([roomName]);
      if (activeRooms.some((room) => room.name === roomName)) await rooms.deleteRoom(roomName);
    } catch {
      // The database transition is idempotent; a retry can close an already ended room.
      return respond({ error: "The meeting ended, but its media room could not be closed. Retry this action." }, 503);
    }
  }
  return respond({ status: nextStatus }, 200);
}
