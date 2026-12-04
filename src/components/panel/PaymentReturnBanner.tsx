import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { Reveal } from "@/components/panel/theme/Reveal";

// Shown on Suscripción when dLocal Go sends the agent back after checkout.
export function PaymentReturnBanner({
  result,
  active,
  planName,
}: {
  result: "exito" | "error";
  active: boolean;
  planName: string | null;
}) {
  if (result === "error") {
    return (
      <Reveal>
        <div className="flex items-start gap-3 rounded-[22px] border border-red-400/30 bg-red-500/10 p-5">
          <XCircle size={20} className="mt-0.5 shrink-0 text-red-400" />
          <div>
            <p className="text-sm font-medium text-white">El pago no se completó.</p>
            <p className="text-xs text-[#d9b3b3]">No se hizo ningún cobro. Podés intentarlo de nuevo eligiendo tu plan abajo.</p>
          </div>
        </div>
      </Reveal>
    );
  }

  return (
    <Reveal>
      <div className="flex items-start gap-3 rounded-[22px] border border-[#13c47f44] bg-[#13c47f12] p-5">
        {active ? (
          <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-[var(--em-2)]" />
        ) : (
          <Clock size={20} className="mt-0.5 shrink-0 text-[var(--em-2)]" />
        )}
        <div>
          <p className="text-sm font-medium text-white">
            {active ? `¡Pago aprobado! Tu plan ${planName ?? ""} ya está activo.` : "¡Pago recibido! Estamos activando tu plan."}
          </p>
          <p className="text-xs text-[#a9b8b1]">
            {active
              ? "Te enviamos la factura electrónica por email en los próximos minutos."
              : "Puede tardar unos minutos. Actualizá esta página en un rato; también te enviamos la factura por email."}
          </p>
        </div>
      </div>
    </Reveal>
  );
}
