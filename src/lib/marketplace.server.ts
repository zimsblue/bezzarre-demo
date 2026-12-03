/**
 * Server-only marketplace core: payment settlement shared by the Midtrans
 * webhook and the manual verification path.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  fetchTransactionStatus,
  mapTransactionStatus,
  MidtransTransactionNotFoundError,
  verifySignature,
  type MidtransStatus,
} from "./midtrans.server";

export type ApplyResult = {
  ok: boolean;
  duplicate?: boolean;
  status?: string;
  message: string;
  orderId?: string | null;
};

function notificationKey(p: MidtransStatus) {
  return [p.order_id, p.status_code ?? "", p.transaction_status, p.transaction_id ?? ""].join("|");
}

/**
 * Applies a Midtrans transaction outcome to our payment / order / wallet.
 * Idempotent: the same notification is only ever processed once.
 *
 * `trusted` = the payload came from our own authenticated status API call.
 * Untrusted payloads (webhook) must carry a valid signature.
 */
export async function applyMidtransOutcome(
  payload: MidtransStatus,
  opts: { trusted: boolean },
): Promise<ApplyResult> {
  if (!opts.trusted) {
    const valid = await verifySignature(payload);
    if (!valid) return { ok: false, message: "Invalid signature" };
  }

  // Re-read the authoritative status straight from Midtrans; never trust
  // amounts or statuses supplied by the caller.
  let authoritative = payload;
  if (!opts.trusted) {
    try {
      authoritative = await fetchTransactionStatus(payload.order_id);
    } catch (error) {
      if (!(error instanceof MidtransTransactionNotFoundError)) throw error;
      // Dashboard URL tests use a signed, synthetic transaction that does not
      // exist at Midtrans. Acknowledge only when it also has no local payment.
      const { data: payment, error: lookupError } = await supabaseAdmin
        .from("payments")
        .select("id")
        .eq("payment_reference", payload.order_id)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (payment) throw error; // A real payment must remain retryable.
      return { ok: true, message: "Notification test acknowledged" };
    }
  }
  if (authoritative.order_id !== payload.order_id) return { ok: false, message: "Reference mismatch" };
  const outcome = mapTransactionStatus(authoritative);
  const gross = Math.round(Number(authoritative.gross_amount ?? 0));
  if (!Number.isSafeInteger(gross) || gross <= 0) return { ok: false, message: "Invalid payment amount" };
  const { data, error } = await supabaseAdmin.rpc("settle_midtrans_payment", {
    _reference: authoritative.order_id,
    _notification_key: notificationKey(authoritative),
    _status: outcome,
    _gross_amount: gross,
    _transaction_id: authoritative.transaction_id ?? "",
    _payment_type: authoritative.payment_type ?? "",
    _payload: authoritative as never,
  });
  if (error) throw new Error(error.message);
  const result = data as { ok: boolean; duplicate?: boolean; status?: string; orderId?: string | null };
  return { ...result, message: result.duplicate ? "Payment already processed" : `Payment ${result.status}` };
}
