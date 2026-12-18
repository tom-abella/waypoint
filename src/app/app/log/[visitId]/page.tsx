import { StopDetail } from "@/components/stop-detail";

export default async function StopPage({ params }: { params: Promise<{ visitId: string }> }) {
  const { visitId } = await params;
  return <StopDetail visitId={visitId} />;
}
