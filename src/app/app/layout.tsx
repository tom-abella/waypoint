import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AppProvider } from "@/components/app-context";
import { AppShell } from "@/components/app-shell";
import { Onboarding } from "@/components/onboarding";
import { createClient, hasSupabaseEnv } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: ReactNode }) {
  if (!hasSupabaseEnv()) redirect("/");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase
    .from("space_members")
    .select("space_id, display_name, hide_partner_until_rated, joined_at, user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership) {
    const metaName = typeof user.user_metadata?.display_name === "string" ? user.user_metadata.display_name : "";
    return <Onboarding email={user.email ?? ""} defaultName={metaName} />;
  }

  const [{ data: space }, { data: members }] = await Promise.all([
    supabase.from("spaces").select("id, name").eq("id", membership.space_id).maybeSingle(),
    supabase
      .from("space_members")
      .select("*")
      .eq("space_id", membership.space_id)
      .order("joined_at", { ascending: true }),
  ]);

  if (!space) redirect("/login");

  return (
    <AppProvider
      value={{
        userId: user.id,
        email: user.email ?? "",
        spaceId: membership.space_id,
        spaceName: space.name,
        initialMembers: members ?? [membership],
      }}
    >
      <AppShell>{children}</AppShell>
    </AppProvider>
  );
}
