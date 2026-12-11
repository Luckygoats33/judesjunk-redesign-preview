-- Admin: delete one or many orders in one step (Orders page). Admin only.
-- Real orders that were not cancelled put their books back in stock first. Test orders never took stock.
create or replace function public.delete_orders(numbers text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ord public.orders; it jsonb; n int := 0; r int := 0;
begin
  if not public.is_admin() then raise exception 'Not allowed.'; end if;
  if numbers is null or cardinality(numbers) = 0 then return jsonb_build_object('deleted', 0, 'restocked', 0); end if;
  if cardinality(numbers) > 500 then raise exception 'Too many orders at once. Delete 500 or fewer.'; end if;
  for ord in select * from public.orders where number = any(numbers) for update loop
    if not ord.is_test and ord.status <> 'cancelled' then
      for it in select * from jsonb_array_elements(ord.items) loop
        update public.books set st = st + coalesce(nullif(it ->> 'qty', '')::int, 1), updated_at = now() where id = (it ->> 'id')::bigint;
        if found then r := r + 1; end if;
      end loop;
    end if;
    delete from public.orders where number = ord.number;
    n := n + 1;
  end loop;
  return jsonb_build_object('deleted', n, 'restocked', r);
end;
$$;
revoke all on function public.delete_orders(text[]) from public, anon;
grant execute on function public.delete_orders(text[]) to authenticated;
