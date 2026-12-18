import { WaypointMark } from "@/components/icons";

export default function AppLoading() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-paper px-6 text-center">
      <WaypointMark className="h-10 w-10 animate-pulse" />
      <p className="eyebrow">Opening the log…</p>
    </div>
  );
}
