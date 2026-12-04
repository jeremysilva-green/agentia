// dLocal Go subscriptions — dLocal bills each plan monthly on its own
// schedule. We read subscriptions and their executions back from the API
// (see syncDlocalGoSubscriptions), rather than relying on webhooks, since
// subscription-execution notifications aren't documented.

const DLOCAL_GO_BASE =
  process.env.DLOCAL_GO_ENV === "production" ? "https://api.dlocalgo.com" : "https://api-sbx.dlocalgo.com";

// Plan ids and subscribe tokens, from GET /v1/subscription/plan/all —
// sandbox and production are separate dLocal Go accounts with their own
// plans, so each needs its own mapping here.
const PRODUCTION_PLANS = {
  pro: { planId: 25309, subscribeToken: "yBfmoPAoyHP3SInj2Vz1sQbTYSOJHLr1" },
  fundador: { planId: 25311, subscribeToken: "tIteWr0dYA5URqWwTvmOWnkXNNSzG3VL" },
  // Confirmed via GET /v1/subscription/plan/all: "Agentia MLS (Multi-Listing)",
  // PYG 300000/month, active.
  mls: { planId: 25793, subscribeToken: "f3rUlIJM3BpF3enOJU2zsxeJjRBjwlLF" },
} as const;

const SANDBOX_PLANS = {
  pro: { planId: 9127, subscribeToken: "BTXe8BkFQ6yCIdbqC9nCsIqNJXzhe4U0" },
  fundador: { planId: 9126, subscribeToken: "JeSsQlVx7IiKBbWXUwEeQvzTRycKLrb7" },
  // Confirmed via GET /v1/subscription/plan/all: "Agentia MLS (Multi-Listing)",
  // PYG 300000/month, active.
  mls: { planId: 9287, subscribeToken: "3o4G9fRvbYKLKjdFnnZ9VEBhXoakN8bW" },
} as const;

export const DLOCAL_GO_PLANS = process.env.DLOCAL_GO_ENV === "production" ? PRODUCTION_PLANS : SANDBOX_PLANS;

export type DlocalGoPlanId = keyof typeof DLOCAL_GO_PLANS;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}

function headers() {
  const apiKey = requireEnv("DLOCAL_GO_API_KEY");
  const secretKey = requireEnv("DLOCAL_GO_SECRET_KEY");
  return {
    authorization: `Bearer ${apiKey}:${secretKey}`,
    "Content-Type": "application/json",
  };
}

export function buildSubscribeUrl(plan: DlocalGoPlanId, externalId: string): string {
  const token = DLOCAL_GO_PLANS[plan].subscribeToken;
  const base = process.env.DLOCAL_GO_ENV === "production" ? "https://checkout.dlocalgo.com" : "https://checkout-sbx.dlocalgo.com";
  return `${base}/validate/subscription/${token}?external_id=${encodeURIComponent(externalId)}`;
}

export type DlocalGoSubscription = {
  id: string;
  status: "CREATED" | "CONFIRMED";
  scheduled_date?: string;
  // The checkout form's own document/email fields — used to match a
  // subscription back to one of our agents (see linkUnlinkedSubscriptions),
  // since dLocal subscriptions don't carry our external_id.
  client_document?: string;
  client_email?: string;
};

export type DlocalGoExecution = {
  order_id: string;
  status: "PENDING" | "COMPLETED" | "DECLINED";
  amount_paid: number;
  checkout_currency: string;
  created_at: string;
  updated_at: string;
  // The agent id we passed as ?external_id= on the subscribe link —
  // confirmed present on the execution object (not the plain subscription
  // listing), and the most reliable signal we have for linking a dLocal
  // subscription back to one of our agents.
  external_id?: string;
};

export async function listDlocalGoSubscriptions(planId: number): Promise<DlocalGoSubscription[]> {
  const res = await fetch(`${DLOCAL_GO_BASE}/v1/subscription/plan/${planId}/subscription/all`, {
    headers: headers(),
  });
  if (!res.ok) throw new Error(`dLocal Go subscription list failed: HTTP ${res.status}`);
  const data = await res.json();
  const list: Array<{
    id: number | string;
    status: "CREATED" | "CONFIRMED";
    scheduled_date?: string;
    client_document?: string;
    client_email?: string;
  }> = data.data ?? data.subscriptions ?? [];
  // dLocal returns id as a number — normalize to string, since that's what
  // we store in and compare against our own text column.
  return list.map((s) => ({ ...s, id: String(s.id) }));
}

export async function listDlocalGoExecutions(planId: number, subscriptionId: string): Promise<DlocalGoExecution[]> {
  const res = await fetch(
    `${DLOCAL_GO_BASE}/v1/subscription/plan/${planId}/subscription/${encodeURIComponent(subscriptionId)}/execution/all`,
    { headers: headers() }
  );
  if (!res.ok) throw new Error(`dLocal Go execution list failed: HTTP ${res.status}`);
  const data = await res.json();
  const list: Array<DlocalGoExecution & { subscription?: { client_document?: string } }> = data.data ?? data.executions ?? [];
  return list;
}

export async function deactivateDlocalGoSubscription(planId: number, subscriptionId: string): Promise<void> {
  const res = await fetch(
    `${DLOCAL_GO_BASE}/v1/subscription/plan/${planId}/subscription/${encodeURIComponent(subscriptionId)}/deactivate`,
    { method: "PATCH", headers: headers() }
  );
  if (!res.ok) throw new Error(`dLocal Go subscription deactivate failed: HTTP ${res.status}`);
}

export type PlanRedirectSummary = { checked: number; updated: string[]; errors: string[] };

/**
 * Makes sure every plan sends the agent back to Agentia after paying:
 * success → /panel/suscripcion?pago=exito, failure → ?pago=error, the
 * checkout's "Volver" button → /panel/suscripcion. dLocal Go stores these
 * per plan (PATCH /v1/subscription/plan/:id); this is idempotent and only
 * patches a plan whose URLs differ, so it is safe to run on every sync.
 * Runs with whichever dLocal account the environment uses (live keys in
 * production), so it needs no manual setup in the dashboard.
 */
export async function ensurePlanRedirectUrls(siteUrl: string): Promise<PlanRedirectSummary> {
  const base = `${siteUrl.replace(/\/$/, "")}/panel/suscripcion`;
  const wanted = { success_url: `${base}?pago=exito`, error_url: `${base}?pago=error`, back_url: base };
  const summary: PlanRedirectSummary = { checked: 0, updated: [], errors: [] };

  for (const plan of Object.keys(DLOCAL_GO_PLANS) as DlocalGoPlanId[]) {
    const { planId } = DLOCAL_GO_PLANS[plan];
    try {
      const res = await fetch(`${DLOCAL_GO_BASE}/v1/subscription/plan/${planId}`, { headers: headers() });
      if (!res.ok) throw new Error(`get HTTP ${res.status}`);
      const current = (await res.json()) as Partial<Record<keyof typeof wanted, string | null>>;
      summary.checked += 1;
      if ((Object.keys(wanted) as (keyof typeof wanted)[]).every((k) => current[k] === wanted[k])) continue;

      const patch = await fetch(`${DLOCAL_GO_BASE}/v1/subscription/plan/${planId}`, {
        method: "PATCH",
        headers: headers(),
        body: JSON.stringify(wanted),
      });
      if (!patch.ok) throw new Error(`patch HTTP ${patch.status}`);
      summary.updated.push(plan);
    } catch (err) {
      summary.errors.push(`${plan}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return summary;
}
