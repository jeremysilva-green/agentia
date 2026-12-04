import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sifenCityLabel } from "@/lib/billing/sifenCityLabel";

// Search over SIFEN's official city list (≈6,800 rows — too many to ship to
// the browser, and PostgREST caps a single read at 1,000 rows). Public data.
// GET ?q=luque → up to 25 matches; GET ?id=<uuid> → that one city.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  const q = (url.searchParams.get("q") ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[%_,()]/g, " ")
    .trim()
    .toUpperCase()
    .slice(0, 60);

  const supabase = await createClient();
  let query = supabase
    .from("sifen_cities")
    .select("id, ciudad_desc, distrito_desc, departamento_desc")
    .order("ciudad_desc")
    .limit(id ? 1 : 200);

  if (id) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ cities: [] });
    query = query.eq("id", id);
  } else {
    if (q.length < 2) return NextResponse.json({ cities: [] });
    query = query.ilike("ciudad_desc", `%${q}%`);
  }

  const { data } = await query;
  // Exact name first, then names starting with the query, then the rest.
  const rank = (name: string) => (name === q ? 0 : name.startsWith(q) ? 1 : 2);
  const cities = (data ?? [])
    .sort((a, b) => rank(a.ciudad_desc) - rank(b.ciudad_desc) || a.ciudad_desc.localeCompare(b.ciudad_desc))
    .slice(0, 25)
    .map((c) => ({ id: c.id, label: sifenCityLabel(c) }));
  return NextResponse.json(
    { cities },
    { headers: { "Cache-Control": "public, max-age=86400" } }
  );
}
