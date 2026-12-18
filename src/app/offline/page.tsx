import type { Metadata } from "next";
import { WaypointMark } from "@/components/icons";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 py-12 text-center">
      <div aria-hidden="true" className="dot-grid pointer-events-none absolute inset-0 opacity-30" />
      <div className="relative max-w-sm">
        <WaypointMark className="mx-auto h-14 w-14" />
        <p className="eyebrow mt-6">Off the map, briefly</p>
        <h1 className="mt-2 font-display text-[2.6rem] leading-[0.95] font-medium tracking-[-0.025em]">
          You&apos;re <span className="text-stamp italic">offline.</span>
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-ink-soft">
          Waypoint needs a connection to open your shared log, so we don&apos;t show you a stale version of it. Reconnect
          and try again — your places will be right where you left them.
        </p>
        <a href="/app" className="btn btn-ink mt-7">
          Try again
        </a>
      </div>
    </div>
  );
}
