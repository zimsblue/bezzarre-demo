# Marketplace transaction system

- [ ] Task F2: Product photo picker, browser resize/upload, storefront cover, detail gallery and seller/chat thumbnails; no database or financial/chat logic changes.

- [x] Task 5: Configure zero-day release and Rp1,000 minimum; add daily automatic payout queue and admin run button; verify isolated queue rules, policy and RPC privileges. Existing withdrawal/payment/accounting functions remain unchanged.
- [ ] Task 5 admin end-to-end verification: blocked by existing missing authenticated EXECUTE on has_role; signed-in admin page rejects the check. Do not alter existing admin permissions under this task's scope. Positive queue tests use transaction-local fixtures and a withdrawal stub, not real user funds.

- [x] Task 3: Remove wallet route, navigation, balance display, payment/top-up UI calls and wording; preserve all wallet data, SQL functions, and legacy notification handling. Verified signed-in pending order redirects to Midtrans Sandbox, removed URL shows 404, and 21 GoPay/pricing tests pass.

- [x] Add server-priced buyer service fee and optional order note; checkout/order breakdown verified with a persisted unpaid order and 11 passing pricing tests; item-based earnings/refund logic and existing payment settlement remain untouched.

- [x] Database-backed products, accounts, cart, orders, wallet ledger, and transaction history.
- [x] Midtrans Sandbox payment creation, verified webhook settlement, duplicate handling, and server-only keys.
- [x] Refund request and operator approval workflow with atomic wallet credit on completion.
- [x] Test signed-in cart, order detail, balance rejection, Sandbox checkout redirect, forged notification rejection.
- [ ] Complete a paid Sandbox transaction and verify webhook settlement, wallet balance, and refund completion end to end. The stored Server Key authenticates with Midtrans Sandbox; requires an actual completed test payment and a trusted administrator to assign operator access.
- [x] Public webhook URL registered in Midtrans Sandbox settings (user-confirmed).
- [x] Diagnose dashboard notification test 500 and acknowledge signed, unknown test references without recording payment changes; local signed/forged tests verified.
- [ ] Re-run Midtrans dashboard “Test notification URL” against the updated public deployment; awaiting dashboard action and production-preview sync.
- [x] Add seller-owned listings, separate reserved earnings ledger/balance, fee configuration, and atomic paid-order/refund hooks.
- [x] Validate seller listing ownership and public access controls in the live preview; remove the temporary listing afterward.
- [ ] Validate paid-sale/refund accounting and duplicate settlement end to end. Blocked until a disposable isolated buyer/seller test environment or completed Sandbox payment is available; avoid creating irreversible earnings in the live ledger.
- [x] Add encrypted seller payout profiles, masked display, audit history, and administrator-approved withdrawal reservations.
- [ ] Connect approved requests to a live Iris Sandbox account. Implementation and signed reconciliation are complete; blocked only by missing `MIDTRANS_IRIS_SANDBOX_API_KEY` and `MIDTRANS_IRIS_SANDBOX_MERCHANT_KEY`.
- [x] Part A: Separate held and withdrawal-reserved balances; buyer-confirmed completion, dispute reporting, five-day release, withdrawal limits/fees/cooldown and payout-page preview.
- [x] Part B: Server- and database-enforced admin checks, admin audit trail, account verification, audited account reveal, and manual paid settlement with separate fee revenue ledger.
- [x] Part C: Iris Sandbox-only dispatch and authenticated idempotent notifications, with missing-key and production guards and manual fallback.
- [x] Replace seller bank details with GoPay, require payout details before listing products, make withdrawal fees zero, and keep admin settlement manual.
- [x] Task 5A: Block refund and dispute requests after buyer receipt confirmation; add Indonesian confirmation dialog and hide post-completion forms. Signed-in dialog/cancel check passed without confirming the real order; 21 existing tests pass.

- [x] Task R1: Replace visible brand names, theme colors, header bee logo and favicon only; storefront and sign-in page verified with loaded bee/favicon, correct palette, no browser errors and build OK; transactions and layouts unchanged.

- [x] Task C1: Added display names, protected chat tables and authenticated server functions, immutable history and atomic sending limit. All 58 tests pass across 6 files; isolated send/read/read-mark flow and signed-in read RPCs verified; deployed grants/RLS and build OK checked. No chat UI, live chat messages, or financial changes.

- [x] Task C2: Public product detail, seller display names, authenticated chat UI, polling, reporting and seller name editing; no database or financial changes. 61 tests passed; public detail/mobile/sign-in CTA and signed-in empty chat/name field verified.
- [ ] Task C2 live send/read/report verification: needs two consenting participant accounts; test-account creation was declined. No real message or report was sent.
