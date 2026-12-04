import { NextResponse } from "next/server";
import { syncDlocalGoSubscriptions } from "@/lib/dlocalGoSync";
import { ensurePlanRedirectUrls } from "@/lib/dlocalGo";
import { getSiteUrl } from "@/lib/siteUrl";

function isAuthorized(request: Request) {
  const bearer = request.headers.get("authorization");
  return bearer === `Bearer ${process.env.CRON_SECRET}`;
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  // Keeps each plan's post-payment redirect pointing back to Suscripción
  // (no-op once set). Never blocks the sync if dLocal refuses it.
  // Production must return to the real domain (the agent's login cookie
  // lives there), never to a *.vercel.app deployment URL.
  const siteUrl = process.env.VERCEL_ENV === "production" ? "https://agentia.com.py" : getSiteUrl();
  const redirects = await ensurePlanRedirectUrls(siteUrl).catch((err) => ({
    checked: 0,
    updated: [],
    errors: [err instanceof Error ? err.message : String(err)],
  }));
  return NextResponse.json({ ok: true, redirects, ...(await syncDlocalGoSubscriptions()) });
}
