import { Resend } from "resend";

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Plain operational alert to the owner (e.g. an invoice that couldn't be
 * issued). Goes to OWNER_ALERT_EMAIL, falling back to info@agentia.com.py.
 * Never throws: an alert failing must not break the flow that raised it.
 */
export async function sendOwnerAlertEmail(subject: string, lines: string[]): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.OWNER_ALERT_EMAIL || "info@agentia.com.py";
  if (!apiKey) {
    console.warn(`[ownerAlert] RESEND_API_KEY not set — skipping alert: ${subject}`);
    return;
  }
  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: "Agentia <info@agentia.com.py>",
      to,
      subject: `[Agentia] ${subject}`,
      html: `<div style="font-family: Inter, -apple-system, sans-serif; font-size: 14px; color: #0E0E0E; line-height: 1.6;">${lines
        .map((l) => `<p style="margin: 0 0 8px;">${escape(l)}</p>`)
        .join("")}</div>`,
    });
    if (error) console.error("[ownerAlert] send failed:", error.message);
  } catch (err) {
    console.error("[ownerAlert] send threw:", err instanceof Error ? err.message : err);
  }
}
