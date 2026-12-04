export function sifenCityLabel(c: { ciudad_desc: string; distrito_desc: string; departamento_desc: string }) {
  return `${c.ciudad_desc} — ${c.distrito_desc}, ${c.departamento_desc}`;
}
