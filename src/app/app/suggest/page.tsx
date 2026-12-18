import type { Metadata } from "next";
import { SuggestClient } from "@/components/suggest-client";

export const metadata: Metadata = { title: "Suggested waypoints" };

export default function SuggestPage() {
  return <SuggestClient />;
}
