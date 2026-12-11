# Jude's Junk redesign preview

Static design preview (homepage, shop page, product page, logo sheet). Not the live store, which is at https://judesjunk.com/. Pages are marked noindex.

## Cart and checkout (test mode)

Works like the Pacific Coast Chems store: the cart lives in the browser, `checkout.html` posts to the `create-order` edge function
on the Supabase project `capraflo-commerce-judesjunk`, and the function prices the order from `public.books` (never from the browser).

- Payment: PayPal (free US shipping) or cash at local pickup (cash discount, 10% by default).
- `settings.data.checkout_mode`: `test` (orders saved as `TEST-n`, flagged `is_test`, stock untouched), `live` or `off`.
- `settings.data.paypal`: the PayPal pay-to shown after ordering. Blank means "Jude will email a PayPal invoice".
- `settings.data.cash_discount_pct`, `settings.data.pickup_note`, `settings.data.email` (store alert address).
- Order emails send only when `RESEND_API_KEY` and `EMAIL_FROM` are set in Edge Function secrets.
- `sync-catalog` copies books from `catalog.json` into `public.books` (adds missing books, never overwrites).
- Source: `backend/supabase/`. No secrets belong in this repo.
