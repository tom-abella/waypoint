import type { Metadata } from "next";
import { UpNextNew } from "@/components/up-next-new";

export const metadata: Metadata = { title: "Add to Up next" };

export default function UpNextNewPage() {
  return <UpNextNew />;
}
