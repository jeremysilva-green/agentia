import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { consultarEstadoPorCdc, obtenerKudeBase64 } from "@/lib/billing/facturasend";
import { sendInvoiceEmail } from "@/lib/email/sendInvoiceEmail";
import { sendOwnerAlertEmail } from "@/lib/email/sendOwnerAlertEmail";

type Service = ReturnType<typeof createServiceClient>;

function isAuthorized(request: Request) {
  const bearer = request.headers.get("authorization");
  return bearer === `Bearer ${process.env.CRON_SECRET}`;
}

/**
 * Downloads the KuDE (invoice PDF) from FacturaSend and stores it in the
 * "invoices" bucket. Returns the storage path, or null if anything failed —
 * every failure is logged (empty response, non-PDF response, upload error).
 */
async function saveKude(service: Service, id: string, cdc: string): Promise<string | null> {
  try {
    const base64 = await obtenerKudeBase64(cdc);
    if (!base64) {
      console.error(`[invoice-status] KUDE empty for ${id} (not ready in FacturaSend yet?)`);
      return null;
    }
    const pdf = Buffer.from(base64, "base64");
    if (pdf.subarray(0, 4).toString("latin1") !== "%PDF") {
      console.error(`[invoice-status] KUDE for ${id} is not a PDF (${pdf.length} bytes)`);
      return null;
    }
    const path = `${id}/kude.pdf`;
    const { error: uploadError } = await service.storage
      .from("invoices")
      .upload(path, pdf, { contentType: "application/pdf", upsert: true });
    if (uploadError) {
      console.error(`[invoice-status] KUDE upload failed for ${id}:`, uploadError);
      return null;
    }
    return path;
  } catch (kudeErr) {
    console.error(`[invoice-status] KUDE fetch failed for ${id}:`, kudeErr);
    return null;
  }
}

/** Sends the invoice email (with the PDF link) and records the outcome. */
async function sendEmailOnce(service: Service, id: string) {
  const emailResult = await sendInvoiceEmail(id);
  await service
    .from("billing_invoices")
    .update(
      emailResult.success
        ? { invoice_email_sent_at: new Date().toISOString(), invoice_email_error: null }
        : { invoice_email_error: emailResult.error }
    )
    .eq("id", id);
}

export async function GET(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const service = createServiceClient();
  const results: Array<{ id: string; status: string; error?: string }> = [];

  // 1. Pending invoices: ask FacturaSend for SIFEN's verdict.
  const { data: pending, error } = await service
    .from("billing_invoices")
    .select("id, cdc")
    .not("cdc", "is", null)
    .eq("invoice_status", "pending");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  for (const record of pending ?? []) {
    if (!record.cdc) continue;
    try {
      const status = await consultarEstadoPorCdc(record.cdc);
      const situacion = status.result.situacion;

      if (situacion === 2 || situacion === 3) {
        const kudeStoragePath = await saveKude(service, record.id, record.cdc);

        // Approval is recorded even without the KuDE; step 2 retries it on
        // every run, and the email waits until the PDF is stored.
        await service
          .from("billing_invoices")
          .update({ invoice_status: "approved", kude_storage_path: kudeStoragePath })
          .eq("id", record.id);
        results.push({ id: record.id, status: kudeStoragePath ? "approved" : "approved_kude_pending" });

        if (kudeStoragePath) {
          await sendEmailOnce(service, record.id);
        } else {
          // Once, at approval time (not on every retry): the agent's email is
          // on hold until the PDF can be stored.
          await sendOwnerAlertEmail("Factura aprobada sin PDF (KuDE)", [
            `Factura (registro): ${record.id}`,
            "La SET la aprobó, pero no se pudo guardar el PDF. Se reintenta cada 15 minutos; el email al agente sale cuando se guarde.",
            "Si sigue fallando, revisá los logs de Vercel ([invoice-status] KUDE …).",
          ]);
        }
      } else if (situacion === 4) {
        // Keep SIFEN's reason (e.g. "1101 Número de timbrado inválido") and
        // alert the owner: rejections need a human (bad RUC, city code, or
        // the FacturaSend/SET account setup itself), not an automatic retry.
        const reason = [status.result.info_codigo, status.result.info_descripcion].filter(Boolean).join(" ") || "Sin detalle";
        await service
          .from("billing_invoices")
          .update({ invoice_status: "rejected", error_message: `SIFEN: ${reason}` })
          .eq("id", record.id);
        results.push({ id: record.id, status: "rejected" });
        await sendOwnerAlertEmail("La SET rechazó una factura", [
          `Factura (registro): ${record.id}`,
          `Motivo de la SET: ${reason}`,
          "Revisalo en FacturaSend. Si el problema es del timbrado o de la cuenta, se rechazarán todas las facturas hasta corregirlo.",
        ]);
      } else {
        results.push({ id: record.id, status: "still_pending" });
      }
    } catch (err) {
      console.error(`[invoice-status] Status poll failed for record ${record.id}:`, err);
      results.push({ id: record.id, status: "error", error: String(err) });
    }
  }

  // 2. Approved invoices still missing their KuDE: retry on every run.
  const { data: missingKude, error: missingError } = await service
    .from("billing_invoices")
    .select("id, cdc, invoice_email_sent_at")
    .eq("invoice_status", "approved")
    .not("cdc", "is", null)
    .is("kude_storage_path", null);

  if (missingError) {
    console.error("[invoice-status] Could not load invoices missing KUDE:", missingError);
  }

  for (const record of missingKude ?? []) {
    if (!record.cdc) continue;
    const kudeStoragePath = await saveKude(service, record.id, record.cdc);
    if (!kudeStoragePath) {
      results.push({ id: record.id, status: "kude_retry_failed" });
      continue;
    }
    await service.from("billing_invoices").update({ kude_storage_path: kudeStoragePath }).eq("id", record.id);
    results.push({ id: record.id, status: "kude_recovered" });

    if (!record.invoice_email_sent_at) await sendEmailOnce(service, record.id);
  }

  return NextResponse.json({ checked: results.length, results });
}
