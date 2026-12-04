import { createServiceClient } from "@/lib/supabase/service";
import { crearDocumento } from "@/lib/billing/facturasend";
import { buildInvoicePayload } from "@/lib/billing/invoiceBuilder";
import { sendOwnerAlertEmail } from "@/lib/email/sendOwnerAlertEmail";
import type { Database } from "@/types/database.types";

export type IssueInvoiceResult =
  | { ok: true; cdc: string }
  | { ok: true; alreadyExists: true }
  | { ok: false; reason: string };

// Statuses a retry may overwrite. "pending"/"approved"/"rejected" already
// have a document at FacturaSend/SIFEN and are never re-sent from here.
const RETRYABLE = ["blocked_missing_data", "error"] as const;

/**
 * Issues the electronic invoice for one approved payment. Idempotent: a
 * payment that already has a document is left alone. A payment whose earlier
 * attempt was blocked (missing fiscal data) or rejected by FacturaSend is
 * retried on the same billing_invoices row, keeping its invoice number.
 * Every blocked/failed attempt emails the owner.
 */
export async function issueInvoiceForPayment(paymentId: string): Promise<IssueInvoiceResult> {
  const service = createServiceClient();

  const { data: existing } = await service
    .from("billing_invoices")
    .select("id, invoice_status, invoice_number")
    .eq("payment_id", paymentId)
    .maybeSingle();
  if (existing && !(RETRYABLE as readonly string[]).includes(existing.invoice_status)) {
    return { ok: true, alreadyExists: true };
  }

  // Upsert onto the existing row when retrying, insert otherwise.
  type InvoiceInsert = Database["public"]["Tables"]["billing_invoices"]["Insert"];
  async function save(fields: InvoiceInsert) {
    if (existing) {
      await service.from("billing_invoices").update(fields).eq("id", existing.id);
    } else {
      await service.from("billing_invoices").insert(fields);
    }
  }

  const result = await buildInvoicePayload(paymentId, { reuseNumber: existing?.invoice_number ?? null });

  if (!result.ok) {
    console.error(`[invoices] blocked for payment ${paymentId}: ${result.reason}`);
    if (result.subscriptionId && result.agentId) {
      await save({
        payment_id: paymentId,
        subscription_id: result.subscriptionId,
        agent_id: result.agentId,
        invoice_status: "blocked_missing_data",
        error_message: result.reason,
      });
      await alert("Factura bloqueada por datos faltantes", paymentId, result.agentId, result.reason);
    }
    return { ok: false, reason: result.reason };
  }

  const base = {
    payment_id: paymentId,
    subscription_id: result.subscriptionId,
    agent_id: result.agentId,
    invoice_number: result.invoiceNumber,
  };

  try {
    const fsResponse = await crearDocumento(result.payload);

    if (fsResponse.success && fsResponse.result?.deList?.[0]) {
      const de = fsResponse.result.deList[0];
      await save({
        ...base,
        cdc: de.cdc,
        lote_id: String(fsResponse.result.loteId),
        invoice_status: "pending", // resolved later by the invoice-status cron
        error_message: null,
      });
      return { ok: true, cdc: de.cdc };
    }

    // FacturaSend's top-level `error` is generic; the useful detail is in
    // `errores` (e.g. "Debe proporcionar el Tipo de Contribuyente…").
    const detail = Array.isArray(fsResponse.errores)
      ? fsResponse.errores
          .map((e) => (e && typeof e === "object" && "error" in e ? String((e as { error: unknown }).error) : JSON.stringify(e)))
          .join(" | ")
      : "";
    const message = [fsResponse.error ?? "FacturaSend returned no document", detail].filter(Boolean).join(" — ");
    console.error("[invoices] FacturaSend invoice creation failed:", message);
    await save({ ...base, invoice_status: "error", error_message: message.slice(0, 1000) });
    await alert("FacturaSend rechazó una factura", paymentId, result.agentId, message);
    return { ok: false, reason: "FacturaSend invoice creation failed" };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[invoices] FacturaSend call threw:", err);
    await save({ ...base, invoice_status: "error", error_message: message });
    await alert("Error al emitir una factura", paymentId, result.agentId, message);
    return { ok: false, reason: "FacturaSend call threw" };
  }
}

/** Retries every blocked/failed invoice of one agent (e.g. after they complete their fiscal data). */
export async function retryInvoicesForAgent(agentId: string): Promise<void> {
  const service = createServiceClient();
  const { data } = await service
    .from("billing_invoices")
    .select("payment_id")
    .eq("agent_id", agentId)
    .in("invoice_status", [...RETRYABLE]);
  for (const row of data ?? []) {
    try {
      await issueInvoiceForPayment(row.payment_id);
    } catch (err) {
      console.error(`[invoices] retry failed for payment ${row.payment_id}:`, err);
    }
  }
}

async function alert(subject: string, paymentId: string, agentId: string, reason: string) {
  const service = createServiceClient();
  const { data: profile } = await service.from("profiles").select("full_name, username").eq("id", agentId).maybeSingle();
  await sendOwnerAlertEmail(subject, [
    `Agente: ${profile?.full_name || profile?.username || agentId}`,
    `Pago: ${paymentId}`,
    `Motivo: ${reason}`,
    "Si faltan datos fiscales, la factura se reintenta sola cuando el agente guarda su perfil. Si es un error de FacturaSend, revisá el motivo.",
  ]);
}
