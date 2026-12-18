import type { Metadata } from "next";
import { LogNew } from "@/components/log-new";

export const metadata: Metadata = { title: "Log a stop" };

export default async function NewStopPage({ searchParams }: { searchParams: Promise<{ placeId?: string }> }) {
  const { placeId } = await searchParams;
  return <LogNew presetPlaceId={typeof placeId === "string" ? placeId : undefined} />;
}
