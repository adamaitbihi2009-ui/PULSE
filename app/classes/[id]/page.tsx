
import ClassDetailsClient from "./ClassDetailsClient";

export const instant = false;

export default async function ClassDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <ClassDetailsClient id={id} />;
}
