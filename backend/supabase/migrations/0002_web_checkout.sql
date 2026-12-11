-- Jude's Junk storefront checkout (CapraFlo Commerce). Mirrors the Pacific Coast Chems flow:
-- the public create-order edge function validates the request, then calls place_web_order() with the service role.
-- Prices always come from public.books, never from the browser.
-- settings.data.checkout_mode: 'test' (default: orders are saved as TEST-n, flagged is_test, stock untouched),
-- 'live' (real JJ- numbers, stock decremented, customer saved) or 'off' (ordering paused).

alter table public.orders add column if not exists is_test boolean not null default false;

create table if not exists public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits int not null default 0
);
alter table public.rate_limits enable row level security; -- no policies: service role only

create or replace function public.hit_rate_limit(p_key text, p_window_seconds int, p_max int) returns boolean
language plpgsql security definer set search_path = public as $$
declare r public.rate_limits;
begin
  insert into public.rate_limits as rl (key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    hits = case when rl.window_start < now() - make_interval(secs => p_window_seconds) then 1 else rl.hits + 1 end,
    window_start = case when rl.window_start < now() - make_interval(secs => p_window_seconds) then now() else rl.window_start end
  returning * into r;
  delete from public.rate_limits where window_start < now() - interval '1 day';
  return r.hits <= p_max;
end;
$$;
revoke all on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;

update public.settings set data =
  jsonb_build_object('checkout_mode', 'test', 'next_test_order', 1, 'paypal', '', 'cash_discount_pct', 10, 'pickup_note', '') || data
where id = 'main';

create or replace function public.place_web_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cfg jsonb; it jsonb; bk public.books; ids bigint[] := '{}'; bid bigint;
  lines jsonb := '[]'; sub numeric(10,2) := 0; disc numeric(10,2) := 0; pct numeric;
  mode text; pay text := p ->> 'payment'; pay_label text; is_t boolean;
  cname text := btrim(coalesce(p #>> '{customer,name}', ''));
  cemail text := lower(btrim(coalesce(p #>> '{customer,email}', '')));
  cphone text := btrim(coalesce(p #>> '{customer,phone}', ''));
  cust_id uuid; ord public.orders; num text;
begin
  select data into cfg from public.settings where id = 'main' for update;
  mode := coalesce(nullif(cfg ->> 'checkout_mode', ''), 'test');
  if mode not in ('test', 'live') then raise exception 'ORDERS_CLOSED'; end if;
  is_t := mode = 'test';
  if pay = 'paypal' then pay_label := 'PayPal';
  elsif pay = 'cash-at-pickup' then pay_label := 'Cash at pickup';
  else raise exception 'PAYMENT_METHOD_INVALID'; end if;
  if cname = '' or cemail = '' then raise exception 'BAD_CUSTOMER'; end if;
  if jsonb_typeof(p -> 'items') <> 'array' or jsonb_array_length(p -> 'items') = 0 then raise exception 'NO_ITEMS'; end if;
  if jsonb_array_length(p -> 'items') > 50 then raise exception 'TOO_MANY_ITEMS'; end if;

  for it in select * from jsonb_array_elements(p -> 'items') loop
    begin bid := (it ->> 'id')::bigint; exception when others then raise exception 'UNKNOWN_ITEM'; end;
    if bid = any(ids) then raise exception 'DUPLICATE_ITEM:%', bid; end if;
    ids := ids || bid;
    select * into bk from public.books where id = bid for update;
    if not found then raise exception 'UNKNOWN_ITEM:%', bid; end if;
    if bk.st < 1 then raise exception 'OUT_OF_STOCK:%', bid; end if;
    if not is_t then update public.books set st = st - 1, updated_at = now() where id = bk.id; end if;
    lines := lines || jsonb_build_object('id', bk.id, 'sku', bk.sku, 'title', bk.n, 'price', bk.p, 'list_price', bk.p, 'qty', 1,
      'thumb', case when bk.th <> '' then bk.th else bk.im end);
    sub := sub + bk.p;
  end loop;

  if pay = 'cash-at-pickup' then
    pct := least(50, greatest(0, coalesce(nullif(cfg ->> 'cash_discount_pct', '')::numeric, 0)));
    disc := round(sub * pct / 100, 2);
  end if;

  if is_t then
    num := 'TEST-' || coalesce(cfg ->> 'next_test_order', '1');
    update public.settings set data = jsonb_set(data, '{next_test_order}', to_jsonb(coalesce((cfg ->> 'next_test_order')::int, 1) + 1)) where id = 'main';
  else
    num := coalesce(cfg ->> 'order_prefix', 'JJ-') || coalesce(cfg ->> 'next_order', '1001');
    update public.settings set data = jsonb_set(data, '{next_order}', to_jsonb(coalesce((cfg ->> 'next_order')::int, 1001) + 1)) where id = 'main';
    select id into cust_id from public.customers where email = cemail;
    if cust_id is null then
      insert into public.customers (name, email, phone) values (cname, cemail, cphone) returning id into cust_id;
    else
      update public.customers set name = cname, phone = case when cphone <> '' then cphone else phone end where id = cust_id;
    end if;
  end if;

  insert into public.orders (number, is_test, customer_id, customer, shipping_address, items, subtotal, shipping, discount, total, payment, source, notes, events)
  values (num, is_t, cust_id,
    jsonb_build_object('name', cname, 'email', cemail, 'phone', cphone),
    case when pay = 'cash-at-pickup' then jsonb_build_object('pickup', true)
      else jsonb_build_object('address1', coalesce(p #>> '{shipping,address1}', ''), 'address2', coalesce(p #>> '{shipping,address2}', ''),
        'city', coalesce(p #>> '{shipping,city}', ''), 'state', coalesce(p #>> '{shipping,state}', ''), 'zip', coalesce(p #>> '{shipping,zip}', ''), 'country', 'US') end,
    lines, sub, 0, disc, sub - disc, pay_label,
    case when is_t then 'Website (test order)' else 'Website' end,
    left(coalesce(p ->> 'notes', ''), 1000),
    jsonb_build_array(jsonb_build_object('at', now(), 'text',
      case when is_t then 'Test order placed on the website. Stock not changed.' else 'Order placed on the website' end, 'by', 'website')))
  returning * into ord;

  return jsonb_build_object('order_number', ord.number, 'is_test', ord.is_test, 'payment', pay, 'subtotal', ord.subtotal,
    'discount', ord.discount, 'shipping', ord.shipping, 'total', ord.total, 'items', ord.items,
    'customer', ord.customer, 'created', ord.created);
end;
$$;
revoke all on function public.place_web_order(jsonb) from public, anon, authenticated;
grant execute on function public.place_web_order(jsonb) to service_role;
