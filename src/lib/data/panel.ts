import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

export async function getAgentContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const [{ data: agentProfile }, { data: subscription }, { data: profile }] = await Promise.all([
    // Own row including private columns (RUC, address, SIFEN), which the
    // user client can no longer read (migration 0088). Scoped to user.id.
    createServiceClient().from("agent_profiles").select("*").eq("id", user.id).single(),
    supabase
      .from("subscriptions")
      .select("*")
      .eq("agent_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("profiles").select("avatar_url, full_name").eq("id", user.id).single(),
  ]);

  return {
    userId: user.id,
    agentProfile,
    subscription,
    avatarUrl: profile?.avatar_url ?? null,
    fullName: profile?.full_name ?? null,
  };
}
