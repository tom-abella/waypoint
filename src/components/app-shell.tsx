"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useApp } from "@/components/app-context";
import {
  BookmarkIcon,
  CompassIcon,
  NotebookIcon,
  PeopleIcon,
} from "@/components/icons";
import { Wordmark } from "@/components/ui";
import { useSpaceData, useSpaceRealtime } from "@/lib/queries";
import { initials } from "@/lib/space";

const NAV = [
  {
    href: "/app",
    label: "Log",
    icon: NotebookIcon,
    isActive: (path: string) => path === "/app" || path.startsWith("/app/log"),
  },
  {
    href: "/app/up-next",
    label: "Up next",
    icon: BookmarkIcon,
    isActive: (path: string) => path.startsWith("/app/up-next"),
  },
  {
    href: "/app/suggest",
    label: "Suggest",
    icon: CompassIcon,
    isActive: (path: string) => path.startsWith("/app/suggest"),
  },
  {
    href: "/app/us",
    label: "Us",
    icon: PeopleIcon,
    isActive: (path: string) => path.startsWith("/app/us"),
  },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { spaceId, userId, initialMembers } = useApp();
  const pathname = usePathname();
  const { data } = useSpaceData(spaceId);
  useSpaceRealtime(spaceId);

  const members = data?.members.length ? data.members : initialMembers;
  const names = members.map((member) => member.display_name);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b-[1.5px] border-ink bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-full max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <Wordmark href="/app" />

          <nav aria-label="Main" className="hidden h-full items-center gap-7 md:flex">
            {NAV.map((item) => {
              const active = item.isActive(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-full items-center border-b-[3px] pt-0.5 font-mono text-[10.5px] font-medium tracking-[0.16em] uppercase no-underline transition-colors ${
                    active ? "border-stamp text-ink" : "border-transparent text-ink-soft hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <Link
            href="/app/us"
            aria-label={`Your space: ${names.join(" and ") || "just you"}`}
            className="group flex items-center gap-2.5 no-underline"
          >
            <span className="hidden text-right sm:block">
              <span className="block font-mono text-[9px] tracking-[0.16em] text-ink-soft uppercase">
                {members.length > 1 ? "Shared log" : "Just you so far"}
              </span>
              <span className="block max-w-[160px] truncate text-[13px] leading-tight font-semibold text-ink">
                {names.join(" + ") || "Your space"}
              </span>
            </span>
            <span className="flex items-center -space-x-2">
              {members.slice(0, 2).map((member, index) => (
                <span
                  key={member.user_id}
                  className={`flex h-8 w-8 items-center justify-center rounded-full border-[1.5px] border-ink font-mono text-[10px] font-medium transition-transform group-hover:-translate-y-0.5 ${
                    member.user_id === userId
                      ? "bg-paper text-ink"
                      : index === 0
                        ? "bg-paper text-ink"
                        : "bg-sun text-ink"
                  }`}
                >
                  {initials(member.display_name)}
                </span>
              ))}
              {members.length < 2 ? (
                <span className="flex h-8 w-8 items-center justify-center rounded-full border-[1.5px] border-dashed border-ink/55 bg-paper font-mono text-sm text-ink-soft">
                  +
                </span>
              ) : null}
            </span>
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-6 pb-28 sm:px-6 sm:pt-8 md:pb-20">{children}</main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-50 border-t-[1.5px] border-ink bg-cream/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {NAV.map((item) => {
            const active = item.isActive(pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-[60px] flex-col items-center justify-center gap-1.5 py-2 font-mono text-[9.5px] font-medium tracking-[0.12em] uppercase no-underline transition-colors ${
                  active ? "text-ink" : "text-ink-soft"
                }`}
              >
                {active ? <span aria-hidden="true" className="absolute top-0 inset-x-5 h-[3px] bg-stamp" /> : null}
                <Icon className={`h-[21px] w-[21px] ${active ? "text-ink" : "text-ink-soft"}`} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
