import Link from "next/link";
import type { ReactNode } from "react";
import {
  BookmarkIcon,
  CompassIcon,
  NotebookIcon,
  PinIcon,
  RouteIcon,
  StarIcon,
  WaypointMark,
} from "@/components/icons";
import { verdictCopy } from "@/lib/space";
import type { Verdict } from "@/lib/types";

export function Wordmark({ href = "/", className = "" }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-2.5 text-ink no-underline ${className}`}
      aria-label="Waypoint home"
    >
      <WaypointMark className="h-8 w-8 shrink-0" />
      <span className="font-display text-[1.7rem] leading-none font-medium tracking-[-0.03em] italic">waypoint</span>
    </Link>
  );
}

export function Stamp({ verdict, className = "" }: { verdict: Verdict; className?: string }) {
  const label = verdictCopy[verdict].label;
  if (!label) return null;
  return <span className={`stamp stamp-${verdict} ${className}`}>{label}</span>;
}

export function Stars({
  value,
  className = "",
  size = "text-base",
}: {
  value: number | null | undefined;
  className?: string;
  size?: string;
}) {
  if (value === null || value === undefined) return null;
  return (
    <span
      role="img"
      aria-label={`${value} out of 5 stars`}
      className={`inline-flex items-center gap-0.5 ${size} ${className}`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <StarIcon
          key={n}
          filled={n <= value}
          className={`h-[1.05em] w-[1.05em] shrink-0 ${n <= value ? "text-ink" : "text-ink/25"}`}
        />
      ))}
    </span>
  );
}

const DOODLES = {
  pin: PinIcon,
  route: RouteIcon,
  bookmark: BookmarkIcon,
  compass: CompassIcon,
  notebook: NotebookIcon,
} as const;

export function EmptyState({
  kicker,
  title,
  body,
  children,
  doodle = "route",
}: {
  kicker?: string;
  title: string;
  body: string;
  children?: ReactNode;
  doodle?: keyof typeof DOODLES;
}) {
  const Doodle = DOODLES[doodle];
  return (
    <div className="dotted-panel relative px-5 py-9 text-center sm:px-10 sm:py-12">
      <div className="mx-auto mb-5 flex h-12 w-12 -rotate-6 items-center justify-center border-[1.5px] border-ink bg-sun shadow-card-sm">
        <Doodle className="h-6 w-6 text-ink" />
      </div>
      {kicker ? <p className="eyebrow">{kicker}</p> : null}
      <h2 className="mx-auto mt-2 max-w-md font-display text-[1.8rem] leading-[1.05] font-medium tracking-[-0.01em] text-ink">
        {title}
      </h2>
      <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-ink-soft">{body}</p>
      {children ? <div className="mt-6 flex flex-wrap items-center justify-center gap-3">{children}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = "That didn't load.",
  message,
  action,
}: {
  title?: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div role="alert" className="relative border-[1.5px] border-ink bg-[#f8e5db] px-5 py-5 shadow-card-sm">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-stamp" />
      <div className="pl-2">
        <p className="eyebrow text-stamp-deep">A small hitch</p>
        <h2 className="mt-1 font-display text-xl font-medium">{title}</h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">{message}</p>
        {action ? <div className="mt-4 flex flex-wrap gap-3">{action}</div> : null}
      </div>
    </div>
  );
}

export function InlineAlert({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "info" }) {
  const classes =
    tone === "error"
      ? "border-stamp/60 bg-[#f8e5db] text-stamp-deep"
      : "border-moss/40 bg-[#e8efe6] text-moss";
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`border px-3.5 py-2.5 text-sm leading-snug ${classes}`}>
      {children}
    </p>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`skeleton ${className}`} />;
}

export function LoadingList({ label = "Opening the notebook…", count = 3 }: { label?: string; count?: number }) {
  return (
    <div role="status" aria-live="polite">
      <p className="eyebrow flex items-center gap-2">
        <span aria-hidden="true" className="inline-block h-2 w-2 animate-pulse rounded-full bg-stamp" />
        {label}
      </p>
      <div className="mt-4 space-y-4">
        {Array.from({ length: count }).map((_, index) => (
          <div key={index} className="border-[1.5px] border-ink/20 bg-cream/60 p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 space-y-2.5">
                <Skeleton className="h-6 w-2/3" />
                <Skeleton className="h-3.5 w-1/2" />
              </div>
              <Skeleton className="h-7 w-28" />
            </div>
            <div className="mt-5 flex gap-2">
              <Skeleton className="h-6 w-16" />
              <Skeleton className="h-6 w-20" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  sub,
  action,
}: {
  eyebrow: string;
  title: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-2 font-display text-[2.4rem] leading-[0.95] font-medium tracking-[-0.025em] text-ink sm:text-[3.1rem]">
          {title}
        </h1>
        {sub ? <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-soft">{sub}</p> : null}
      </div>
      {action ? <div className="flex shrink-0 flex-wrap gap-3">{action}</div> : null}
    </header>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="eyebrow inline-flex items-center gap-1.5 no-underline transition-colors hover:text-ink">
      <span aria-hidden="true">←</span> {children}
    </Link>
  );
}

export function OsmCredit({ className = "" }: { className?: string }) {
  return (
    <p className={`text-[12px] leading-snug text-ink-soft ${className}`}>
      Place search uses free{" "}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="link text-ink">
        OpenStreetMap
      </a>{" "}
      data, © OpenStreetMap contributors.
    </p>
  );
}
