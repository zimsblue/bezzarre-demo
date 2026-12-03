<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Marketplace transaction architecture

- Product-photo preparation runs only in browser event handlers; user-scoped storage uploads precede listing creation and failed attempts clean up uploaded files, preserving photo order and avoiding partial listings.

- Wallet routes and UI actions are retired; preserve wallet storage, SQL functions, server functions, and legacy top-up webhook handling so historical data and pending notifications remain supported.

- All money movement runs through SECURITY DEFINER Postgres functions (`wallet_credit`, `wallet_pay_order`, `complete_refund`, `settle_midtrans_payment`), executable only by `service_role`, so balance changes stay atomic and auditable.
- App-internal logic lives in `src/lib/marketplace.functions.ts` (TanStack server functions); server-only code lives in `*.server.ts` and is imported inside handlers only.
- Midtrans is isolated in `src/lib/midtrans.server.ts`; sandbox vs production is decided solely by `MIDTRANS_IS_PRODUCTION` plus the key secrets.
- Webhook `src/routes/api/public/midtrans/notification.ts` verifies the SHA-512 signature, re-fetches authoritative status from Midtrans, and deduplicates via the unique `payment_notifications.notification_key`; only a signed reference absent both at Midtrans and in local payments gets a harmless 200 acknowledgment, so dashboard tests pass without settling funds.
- Prices and payable amounts are always read from the database; client-supplied amounts are never trusted.
- Buyer order fee tiers live only in `order-pricing.server.ts`, reused by cart quotes and order creation; totals include fees but item snapshots remain fee-free to isolate seller earnings and refunds. Platform service fee revenue is aggregated from PAID orders, not a new ledger.
- Midtrans return URLs derive from the incoming server request origin, not caller input, so payment callbacks cannot be redirected to an attacker-controlled site.
- Pending Midtrans order payments are reused instead of issuing repeated payment requests for the same order.
- The orders parent renders an Outlet and its list lives at the index child, so dynamic order detail routes render instead of being hidden by the list.
- Seller ownership is assigned by the authenticated database default and snapshotted on order items; historical seeded listings remain unassigned, preventing invented earnings attribution.
- Buyer refunds are paid manually to an encrypted GoPay number stored on the refund; complete_refund no longer credits the wallet, and refund queries never select the encrypted column.
- Seller earnings stay separate from buyer wallets; payout accounts are server-encrypted, withdrawals use distinct held/available/withdrawal-reserved buckets, payout destinations are GoPay numbers settled manually by admins, and the Sandbox-only Iris dispatch code stays hidden behind a UI flag rather than deleted.
- Automatic payout queuing reuses the atomic withdrawal RPC under seller balance locks; only the daily database job and a server-authorized admin action can invoke it, preserving manual settlement and accounting.

- Reuse BeeLogo for brand icons and serve the shared SVG from public/favicon.svg, so header and browser identity stay consistent.

- Chat reads use participant-scoped RLS; writes use authenticated server functions and service-only operations, with profile-row locks for atomic per-caller sending limits and immutable history triggers to preserve messages.
- Expose chat profile identity only through explicit id/display_name projections; keep email inside account setup to avoid sharing private profile fields.

- Public product surfaces expose only active products and seller id/display_name; chat selection lives in URL search, with polling and participant-scoped reads so sharing links never bypasses access checks.
