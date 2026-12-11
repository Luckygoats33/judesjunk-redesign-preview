// Jude's Junk: copy books from the storefront's catalog.json into public.books so checkout can price from the database.
// Adds books the database does not have yet; never overwrites a book that is already there (admin edits win).
// Allowed when public.books is empty (first load) or when the caller is a signed-in admin.
import { createClient } from "npm:@supabase/supabase-js@2";

const CATALOG_URL = "https://luckygoats33.github.io/judesjunk-redesign-preview/catalog.json";
const ORIGINS = [/^https?:\/\/localhost(:\d+)?$/, /^https?:\/\/127\.0\.0\.1(:\d+)?$/, /^https:\/\/luckygoats33\.github\.io$/, /^https:\/\/(www\.)?judesjunk\.com$/];
function cors(req: Request): Record<string, string> {
  const o = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.some((r) => r.test(o)) ? o : "https://luckygoats33.github.io",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Vary": "Origin",
  };
}
const json = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });
const url = Deno.env.get("SUPABASE_URL")!;
const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);
  const { count: before, error: cErr } = await db.from("books").select("id", { count: "exact", head: true });
  if (cErr) return json(req, { error: cErr.message }, 500);
  if ((before ?? 0) > 0) {
    const auth = req.headers.get("authorization") ?? "";
    const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY") ?? "", { global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: ok } = await user.rpc("is_admin");
    if (ok !== true) return json(req, { error: "Sign in as an admin to sync the catalog." }, 403);
  }
  const res = await fetch(CATALOG_URL + "?t=" + Date.now(), { headers: { "Cache-Control": "no-cache" } });
  if (!res.ok) return json(req, { error: "Could not load the catalog (" + res.status + ")" }, 502);
  const cat = await res.json();
  if (!Array.isArray(cat) || cat.length === 0 || cat.length > 20000) return json(req, { error: "Catalog looks wrong" }, 502);
  const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
  const rows = cat.filter((b: any) => Number.isInteger(b?.id)).map((b: any) => ({
    id: b.id, n: str(b.n), s: str(b.s), i: str(b.i), g: str(b.g), gr: str(b.gr), e: str(b.e),
    t: Array.isArray(b.t) ? b.t.map(str) : [], sg: Number.parseInt(b.sg, 10) || 0, k: str(b.k),
    p: Number(b.p) || 0, st: Math.max(0, Number.parseInt(b.st, 10) || 0), sku: str(b.sku), im: str(b.im), th: str(b.th),
    b: Array.isArray(b.b) ? b.b.map(str) : [], c: str(b.c), pq: str(b.pq),
  }));
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from("books").upsert(rows.slice(i, i + 200), { onConflict: "id", ignoreDuplicates: true });
    if (error) return json(req, { error: error.message, at: i }, 500);
  }
  const { count: after } = await db.from("books").select("id", { count: "exact", head: true });
  return json(req, { ok: true, catalog: rows.length, before: before ?? 0, after: after ?? 0, added: (after ?? 0) - (before ?? 0) });
});
