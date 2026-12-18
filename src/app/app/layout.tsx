import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppProvider } from "@/components/app-context";
import { AppShell } from "@/components/app-shell";
import { Onboarding } from "@/components/onboarding";
import { createClient, hasSupabaseEnv } from "@/lib/supabase/server";
import type { SpaceKind, SpaceSummary } from "@/lib/types";

function spaceKindRank(kind: SpaceKind): number {
  return kind === "personal" ? 0 : 1;
}

export default async function AppLayout({ children }: { children: ReactNode }) {
  if (!hasSupabaseEnv()) redirect("/");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: memberships, error: membershipError } = await supabase
    .from("space_members")
    .select("space_id, joined_at")
    .eq("user_id", user.id)
    .order("joined_at", { ascending: true });

  if (membershipError) {
    return (
      <div className="mx-auto max-w-lg px-5 py-16">
        <p className="eyebrow">A small hitch</p>
        <h1 className="mt-2 font-display text-3xl font-medium">Couldn&apos;t open your spaces.</h1>
        <p className="mt-2 text-[15px] text-ink-soft">Check your connection and try reloading.</p>
      </div>
    );
  }

  if (!memberships || memberships.length === 0) {
    const metaName = typeof user.user_metadata?.display_name === "string" ? user.user_metadata.display_name : "";
    return <Onboarding email={user.email ?? ""} defaultName={metaName} />;
  }

  const { data: spaceRows, error: spacesError } = await supabase
    .from("spaces")
    .select("id, name, kind")
    .in(
      "id",
      memberships.map((membership) => membership.space_id),
    );
  if (spacesError || !spaceRows || spaceRows.length === 0) redirect("/login");

  const spaceById = new Map(spaceRows.map((space) => [space.id, space]));
  const ordered: SpaceSummary[] = [];
  for (const membership of memberships) {
    const space = spaceById.get(membership.space_id);
    if (space) ordered.push({ id: space.id, name: space.name, kind: space.kind });
  }
  if (ordered.length === 0) redirect("/login");

  const spaces = [...ordered].sort((a, b) => spaceKindRank(a.kind) - spaceKindRank(b.kind));
  const personal = spaces.find((space) => space.kind === "personal");
  const shared = spaces.filter((space) => space.kind === "shared");

  const cookieStore = await cookies();
  const savedSpaceId = cookieStore.get("wp_space")?.value;
  const current =
    spaces.find((space) => space.id === savedSpaceId) ?? shared[0] ?? personal ?? spaces[0]!;

  const { data: members } = await supabase
    .from("space_members")
    .select("*")
    .eq("space_id", current.id)
    .order("joined_at", { ascending: true });

  return (
    <AppProvider
      value={{
        userId: user.id,
        email: user.email ?? "",
        spaceId: current.id,
        spaceName: current.name,
        spaceKind: current.kind,
        spaces,
        initialMembers: members ?? [],
      }}
    >
      <AppShell>{children}</AppShell>
    </AppProvider>
  );
}
