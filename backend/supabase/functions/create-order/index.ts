// Jude's Junk public order endpoint (CapraFlo Commerce). Same shape as the Pacific Coast Chems create-order function.
// GET  -> public checkout settings { mode, paypal, cash_discount_pct, pickup_note, store_name }.
// POST -> places an order through place_web_order() (service role). Prices come from public.books, never the browser.
// Payment: "paypal" (free US shipping, address required) or "cash-at-pickup" (local pickup, cash discount from settings).
// Honeypot field "website", 5 orders per 10 minutes per IP. No secrets in this file.
// Optional email: set RESEND_API_KEY and EMAIL_FROM in Edge Function secrets. Without them orders still save.
import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGINS = [/^https?:\/\/localhost(:\d+)?$/, /^https?:\/\/127\.0\.0\.1(:\d+)?$/, /^https:\/\/luckygoats33\.github\.io$/, /^https:\/\/(www\.)?judesjunk\.com$/];
function cors(req: Request): Record<string, string> {
  const o = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.some((r) => r.test(o)) ? o : "https://luckygoats33.github.io",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Max-Age": "86400", "Vary": "Origin",
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json", "Cache-Control": "no-store" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const clean = (v: unknown, max = 200) => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
const EMAIL_RE = /^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[a-z]{2,}$/i;
const US_STATE = new Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "));
const money = (n: number) => "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
async function sha256(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const ERRORS: Record<string, [number, string]> = {
  ORDERS_CLOSED: [503, "Ordering is paused right now. Please try again later."],
  PAYMENT_METHOD_INVALID: [400, "Please choose how you want to pay: PayPal or cash at local pickup."],
  BAD_CUSTOMER: [400, "Please enter your name and email."],
  NO_ITEMS: [400, "Your cart is empty."],
  TOO_MANY_ITEMS: [400, "Too many books in one order."],
  UNKNOWN_ITEM: [409, "A book in your cart is no longer listed."],
  DUPLICATE_ITEM: [400, "A book is in your cart twice."],
  OUT_OF_STOCK: [409, "A book in your cart has just sold."],
};

async function settings(): Promise<Record<string, any>> {
  const { data } = await db.from("settings").select("data").eq("id", "main").single();
  return (data?.data ?? {}) as Record<string, any>;
}

async function sendEmails(o: any, cfg: Record<string, any>) {
  const key = Deno.env.get("RESEND_API_KEY"), from = Deno.env.get("EMAIL_FROM");
  if (!key || !from) return;
  const { data: tpl } = await db.from("templates").select("subject, body").eq("id", "order_received").single();
  const items = (o.items as any[]).map((i) => "- " + i.title + "  " + money(i.price)).join("\n");
  const vars: Record<string, string> = { name: o.customer.name, order_number: o.order_number, items, total: money(o.total), store_name: cfg.store_name ?? "Jude's Junk" };
  const fill = (s: string) => s.replace(/\{\{(\w+)\}\}/g, (_m, k) => vars[k] ?? "");
  const pay = o.payment === "paypal"
    ? (cfg.paypal ? "Pay with PayPal: send " + money(o.total) + " to " + cfg.paypal + " and put only your order number in the note." : "We will email you a PayPal invoice for " + money(o.total) + ".")
    : "Pay " + money(o.total) + " in cash at local pickup. " + (cfg.pickup_note ?? "");
  const text = (o.is_test ? "TEST ORDER. Nothing will be charged or shipped.\n\n" : "") + fill(tpl?.body ?? "Thanks for your order {{order_number}}.\n\n{{items}}\n\nTotal: {{total}}") + "\n\n" + pay;
  const send = (to: string, subject: string, body: string) => fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text: body, reply_to: EMAIL_RE.test(cfg.email ?? "") ? cfg.email : undefined }),
  }).then(async (r) => { if (!r.ok) console.error("email failed", r.status, await r.text()); });
  const jobs = [send(o.customer.email, (o.is_test ? "[TEST] " : "") + fill(tpl?.subject ?? "We got your order {{order_number}}"), text)];
  if (EMAIL_RE.test(cfg.email ?? "")) jobs.push(send(cfg.email, (o.is_test ? "[TEST] " : "") + "New order " + o.order_number + " (" + money(o.total) + ")", o.customer.name + " <" + o.customer.email + "> " + (o.customer.phone ?? "") + "\n\n" + items + "\n\nTotal: " + money(o.total) + "\n" + pay));
  await Promise.allSettled(jobs);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method === "GET") {
    const c = await settings();
    return json(req, { mode: c.checkout_mode || "test", paypal: c.paypal || "", cash_discount_pct: Number(c.cash_discount_pct) || 0, pickup_note: c.pickup_note || "", store_name: c.store_name || "Jude's Junk" });
  }
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);
  const raw = await req.text();
  if (raw.length > 20000) return json(req, { error: "Request too large" }, 413);
  let b: any;
  try { b = JSON.parse(raw); } catch { return json(req, { error: "Invalid JSON" }, 400); }

  // Honeypot: real buyers never fill this. Pretend success so bots learn nothing.
  if (clean(b?.website) || clean(b?.customer?.website)) return json(req, { ok: true, order_number: "JJ-" + (2000 + Math.floor(Math.random() * 7000)) });

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("cf-connecting-ip") || "unknown";
  const { data: allowed, error: rlErr } = await db.rpc("hit_rate_limit", { p_key: "order:" + (await sha256(ip + "|jj")).slice(0, 32), p_window_seconds: 600, p_max: 5 });
  if (rlErr) console.error("rate limit", rlErr.message);
  else if (allowed !== true) return json(req, { error: "Too many orders from this connection. Please wait a few minutes." }, 429);

  const c = b?.customer ?? {}, sh = b?.shipping ?? {};
  const pay = clean(b?.payment, 40).toLowerCase();
  const customer = { name: clean(c.name, 120), email: clean(c.email, 200).toLowerCase(), phone: clean(c.phone, 40) };
  const shipping = { address1: clean(sh.address1, 200), address2: clean(sh.address2, 200), city: clean(sh.city, 100), state: clean(sh.state, 60).toUpperCase(), zip: clean(sh.zip, 20) };
  const errs: string[] = [];
  if (customer.name.length < 2) errs.push("name");
  if (!EMAIL_RE.test(customer.email)) errs.push("email");
  if (pay !== "paypal" && pay !== "cash-at-pickup") return json(req, { error: ERRORS.PAYMENT_METHOD_INVALID[1], code: "PAYMENT_METHOD_INVALID" }, 400);
  if (pay === "paypal") {
    if (shipping.address1.length < 3) errs.push("address");
    if (!/^[A-Za-z][A-Za-z .'-]{1,99}$/.test(shipping.city)) errs.push("city");
    if (!US_STATE.has(shipping.state)) errs.push("state");
    if (!/^\d{5}(-\d{4})?$/.test(shipping.zip)) errs.push("zip");
  }
  if (!Array.isArray(b?.items) || b.items.length === 0) return json(req, { error: ERRORS.NO_ITEMS[1], code: "NO_ITEMS" }, 400);
  if (errs.length) return json(req, { error: "Please check: " + errs.join(", "), fields: errs }, 400);

  const items = b.items.slice(0, 51).map((i: any) => ({ id: Number.parseInt(String(i?.id), 10) }));
  const { data, error } = await db.rpc("place_web_order", { p: { customer, shipping, items, payment: pay, notes: clean(b?.notes, 1000) } });
  if (error) {
    const [code, id] = (error.message || "").split(":");
    const known = ERRORS[code];
    if (known) return json(req, { error: known[1], code, id: id ? Number(id) : undefined }, known[0]);
    console.error("place_web_order failed", error);
    return json(req, { error: "We could not place your order. Please try again." }, 500);
  }

  const cfg = await settings();
  const work = sendEmails(data, cfg).catch((e) => console.error("email", e));
  // @ts-ignore EdgeRuntime is provided by Supabase
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(work); else await work;

  return json(req, { ok: true, order_number: data.order_number, is_test: data.is_test, payment: data.payment, subtotal: data.subtotal, discount: data.discount, shipping: data.shipping, total: data.total, items: data.items, paypal: cfg.paypal || "", pickup_note: cfg.pickup_note || "" });
});
