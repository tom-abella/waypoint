import type { Metadata } from "next";
import { UsClient } from "@/components/us-client";

export const metadata: Metadata = { title: "Us" };

export default function UsPage() {
  return <UsClient />;
}
