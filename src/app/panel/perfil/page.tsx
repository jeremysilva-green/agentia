import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { AgentProfileForm } from "@/components/panel/AgentProfileForm";
import { Reveal } from "@/components/panel/theme/Reveal";
import { copy } from "@/lib/copy";

export default async function AgentProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/ingresar");
  const service = createServiceClient();

  const [{ data: profile }, { data: agentProfile }] = await Promise.all([
    // Own row; ci/ruc/address/sifen are private columns (migration 0088).
    service.from("profiles").select("full_name, phone, avatar_url, ci").eq("id", user.id).single(),
    service
      .from("agent_profiles")
      .select("city, ruc, brand_name, logo_url, address, sifen_ciudad_id")
      .eq("id", user.id)
      .single(),
  ]);

  // The form's city picker works with sifen_cities row ids; the profile
  // stores SIFEN's ciudad code.
  const { data: sifenCity } = agentProfile?.sifen_ciudad_id
    ? await supabase.from("sifen_cities").select("id").eq("ciudad_id", agentProfile.sifen_ciudad_id).limit(1).maybeSingle()
    : { data: null };
  const sifenCityId = sifenCity?.id ?? null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.12em] text-[var(--em-2)] uppercase">
          <span className="panel-pulse-dot" />
          Tu cuenta
        </div>
        <h1 className="mt-2 font-display text-[clamp(28px,4vw,40px)] font-semibold text-white">{copy.profile.title}</h1>
        <p className="mt-2 text-[15px] text-[var(--muted)]">{copy.profile.agentSubtitle}</p>
      </div>
      <Reveal>
        <AgentProfileForm
          userId={user.id}
          avatarUrl={profile?.avatar_url ?? null}
          fullName={profile?.full_name ?? null}
          phone={profile?.phone ?? null}
          city={agentProfile?.city ?? null}
          ruc={agentProfile?.ruc ?? null}
          brandName={agentProfile?.brand_name ?? null}
          logoUrl={agentProfile?.logo_url ?? null}
          ci={profile?.ci ?? null}
          address={agentProfile?.address ?? null}
          sifenCityId={sifenCityId}
        />
      </Reveal>
    </div>
  );
}
