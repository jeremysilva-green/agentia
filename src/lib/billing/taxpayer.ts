// SIFEN needs the taxpayer type whenever the invoice receiver has a RUC
// (FacturaSend: "Debe proporcionar el Tipo de Contribuyente en
// data.cliente.tipoContribuyente"). 1 = persona física, 2 = persona jurídica.
//
// In Paraguay, companies' RUCs are 8 digits starting with 80 (80012345-6);
// an individual's RUC is their cédula number plus a check digit
// (1234567-8). Anything that isn't clearly a company is treated as a person.
export function rucTipoContribuyente(ruc: string): 1 | 2 {
  const base = ruc.replace(/\./g, "").split("-")[0];
  return /^80\d{6}$/.test(base) ? 2 : 1;
}

// Agents need these on file before they can pay (and for the invoice to be
// issued). Mirrors the checks in buildInvoicePayload.
export function missingFiscalFields(fields: {
  address: string | null | undefined;
  sifenCiudadId: number | null | undefined;
  fullName: string | null | undefined;
  ruc: string | null | undefined;
  ci: string | null | undefined;
}): string[] {
  const missing: string[] = [];
  if (!fields.fullName) missing.push("nombre completo");
  if (!fields.ruc && !fields.ci) missing.push("RUC o cédula");
  if (!fields.address) missing.push("dirección");
  if (!fields.sifenCiudadId) missing.push("ciudad fiscal");
  return missing;
}
