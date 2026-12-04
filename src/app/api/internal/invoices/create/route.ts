import { NextResponse } from "next/server";
import { issueInvoiceForPayment } from "@/lib/billing/issueInvoice";

/**
 * Called by the payments_notify_approved Postgres trigger (see migration
 * 0052_billing_invoices.sql) the moment a payments row flips to
 * status: 'approved'. The work lives in issueInvoiceForPayment, which is
 * also used to retry blocked/failed invoices.
 */
function isAuthorizedInternalRequest(req: Request): boolean {
  const auth = req.headers.get("authorization");
  return auth === `Bearer ${process.env.INTERNAL_BILLING_SECRET}`;
}

export async function POST(req: Request) {
  if (!isAuthorizedInternalRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { payment_id?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const paymentId = body.payment_id;
  if (!paymentId) {
    return NextResponse.json({ error: "payment_id is required" }, { status: 400 });
  }

  const result = await issueInvoiceForPayment(paymentId);
  if (!result.ok && result.reason === "FacturaSend call threw") {
    return NextResponse.json(result, { status: 502 });
  }
  return NextResponse.json(result);
}
