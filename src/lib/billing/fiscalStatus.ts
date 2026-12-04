import { createServiceClient } from "@/lib/supabase/service";
import { missingFiscalFields } from "./taxpayer";

// Reads the agent's own private billing fields with the service client
// (they aren't readable through the user client since migration 0088).
export async function missingFiscalFieldsFor(agentId: string): Promise<string[]> {
  const service = createServiceClient();
  const [{ data: agent }, { data: profile }] = await Promise.all([
    service.from("agent_profiles").select("address, sifen_ciudad_id, ruc").eq("id", agentId).maybeSingle(),
    service.from("profiles").select("full_name, ci").eq("id", agentId).maybeSingle(),
  ]);
  return missingFiscalFields({
    address: agent?.address,
    sifenCiudadId: agent?.sifen_ciudad_id,
    fullName: profile?.full_name,
    ruc: agent?.ruc,
    ci: profile?.ci,
  });
}
