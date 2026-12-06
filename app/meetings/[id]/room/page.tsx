
import MeetingRoomClient from "./MeetingRoomClient";

export const instant = false;

export default async function MeetingRoomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <MeetingRoomClient meetingId={id} />;
}
