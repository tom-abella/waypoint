"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";
import { useApp } from "@/components/app-context";
import {
  BookmarkIcon,
  CompassIcon,
  NotebookIcon,
  PeopleIcon,
} from "@/components/icons";
import { Wordmark } from "@/components/ui";
import { useSpaceData, useSpaceRealtime } from "@/lib/queries";
import { selectSpace } from "@/lib/space-actions";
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
  const { spaceId, spaceKind, spaces, userId, initialMembers } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [switching, startTransition] = useTransition();
  const { data } = useSpaceData(spaceId);
  useSpaceRealtime(spaceId);

  const members = data?.members.length ? data.members : initialMembers;
  const names = members.map((member) => member.display_name);
  const personal = spaces.find((space) => space.kind === "personal");
  const shared = spaces.filter((space) => space.kind === "shared");

  function switchTo(nextSpaceId: string) {
    if (nextSpaceId === spaceId || switching) return;
    startTransition(async () => {
      await selectSpace(nextSpaceId);
      router.refresh();
    });
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b-[1.5px] border-ink bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto flex min-h-16 w-full max-w-4xl items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:px-6 md:gap-x-4 md:py-0">
          <Wordmark href="/app" />

          <div
            role="group"
            aria-label="Switch space"
            className={`flex shrink-0 items-stretch border-[1.5px] border-ink bg-cream shadow-card-sm transition-opacity ${
              switching ? "opacity-60" : ""
            }`}
          >
            {personal ? (
              <button
                type="button"
                aria-pressed={spaceId === personal.id}
                aria-label="Personal space: Me"
                onClick={() => switchTo(personal.id)}
                disabled={switching}
                className={`inline-flex min-h-9 cursor-pointer items-center justify-center px-2.5 font-mono text-[10px] font-medium tracking-[0.12em] uppercase transition-colors disabled:cursor-wait ${
                  spaceId === personal.id ? "bg-ink text-paper" : "bg-cream text-ink-soft hover:bg-sun hover:text-ink"
                }`}
              >
                Me
              </button>
            ) : null}
            {shared.length > 0 ? (
              shared.map((space) => (
                <button
                  key={space.id}
                  type="button"
                  aria-pressed={spaceId === space.id}
                  aria-label={`Shared space: ${space.name}`}
                  title={space.name}
                  onClick={() => switchTo(space.id)}
                  disabled={switching}
                  className={`inline-flex min-h-9 max-w-[110px] cursor-pointer items-center justify-center truncate border-l-[1.5px] border-ink px-2.5 font-mono text-[10px] font-medium tracking-[0.12em] uppercase transition-colors disabled:cursor-wait ${
                    spaceId === space.id ? "bg-ink text-paper" : "bg-cream text-ink-soft hover:bg-sun hover:text-ink"
                  }`}
                >
                  {shared.length === 1 ? "Us" : space.name || "Us"}
                </button>
              ))
            ) : (
              <button
                type="button"
                title="Start a shared space"
                onClick={() => router.push("/app/us")}
                className="inline-flex min-h-9 cursor-pointer items-center justify-center border-l-[1.5px] border-ink bg-cream px-2.5 font-mono text-[10px] font-medium tracking-[0.12em] text-ink-soft uppercase transition-colors hover:bg-sun hover:text-ink"
              >
                Us
              </button>
            )}
          </div>

          <nav aria-label="Main" className="hidden h-full items-center gap-6 md:flex">
            {NAV.map((item) => {
              const active = item.isActive(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-16 items-center border-b-[3px] pt-0.5 font-mono text-[10.5px] font-medium tracking-[0.16em] uppercase no-underline transition-colors ${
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
            className="group flex min-w-0 items-center gap-2.5 no-underline"
          >
            <span className="hidden text-right sm:block">
              <span className="block font-mono text-[9px] tracking-[0.16em] text-ink-soft uppercase">
                {spaceKind === "personal" ? "Personal log" : members.length > 1 ? "Shared log" : "Shared log · just you"}
              </span>
              <span className="block max-w-[130px] truncate text-[13px] leading-tight font-semibold text-ink">
                {names.join(" + ") || "Your space"}
              </span>
            </span>
            <span className="flex items-center -space-x-2">
              {spaceKind === "personal" ? (
                <span className="flex h-8 w-8 items-center justify-center rounded-full border-[1.5px] border-ink bg-paper font-mono text-[10px] font-medium text-ink">
                  {initials(names[0] ?? "Me")}
                </span>
              ) : (
                <>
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
                </>
              )}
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
