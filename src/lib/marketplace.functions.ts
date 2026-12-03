import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isValidGoPayNumber, normalizeGoPayNumber } from "./gopay";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getRequest } from "@tanstack/react-start/server";

/* ------------------------------------------------------------------ utils */

function orderNumber() {
  const d = new Date();
  const stamp = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `ORD-${stamp}-${rand}`;
}

function paymentReference(prefix: string) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function ensureAccountFor(userId: string, email?: string | null) {
  const db = await admin();
  const { error } = await db.rpc("ensure_user_setup", {
    _user_id: userId,
    ...(email ? { _email: email } : {}),
  });
  if (error) throw new Error(error.message);
}

/* --------------------------------------------------------------- products */

export const listProducts = createServerFn({ method: "GET" }).handler(async () => {
  const { createClient } = await import("@supabase/supabase-js");
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  const client = createClient(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
  const { data, error } = await client
    .from("products")
    .select("id,name,description,price,product_type,is_refundable,stock,image_url,seller_id")
    .eq("is_active", true)
    .order("price", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
});

/* ----------------------------------------------------------------- wallet */

export const getAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAccountFor(context.userId, context.claims?.email as string | undefined);
    const db = await admin();
    const [{ data: wallet }, { data: txs }] = await Promise.all([
      db.from("wallets").select("*").eq("user_id", context.userId).single(),
      db
        .from("wallet_transactions")
        .select("*")
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);
    return { wallet, transactions: txs ?? [], email: (context.claims?.email as string) ?? null };
  });

/* ------------------------------------------------------------------- cart */

export const getCart = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("cart_items")
      .select("id,quantity,product:products(id,name,price,product_type,is_refundable,stock)")
      .eq("user_id", context.userId)
      .order("created_at");
    if (error) throw new Error(error.message);
    const items = data ?? [];
    const { calculateOrderTotals } = await import("./order-pricing.server");
    const itemsSubtotal = items.reduce(
      (sum, item) => sum + Number(item.product?.price ?? 0) * item.quantity,
      0,
    );
    return { items, ...calculateOrderTotals(itemsSubtotal) };
  });

export const addToCart = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(20).default(1) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: existing } = await db
      .from("cart_items")
      .select("id,quantity")
      .eq("user_id", context.userId)
      .eq("product_id", data.productId)
      .maybeSingle();
    if (existing) {
      const { error } = await db
        .from("cart_items")
        .update({ quantity: Math.min(existing.quantity + data.quantity, 99) })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await db
        .from("cart_items")
        .insert({ user_id: context.userId, product_id: data.productId, quantity: data.quantity });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const setCartQuantity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ itemId: z.string().uuid(), quantity: z.number().int().min(0).max(99) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    if (data.quantity === 0) {
      await db.from("cart_items").delete().eq("id", data.itemId).eq("user_id", context.userId);
    } else {
      await db
        .from("cart_items")
        .update({ quantity: data.quantity })
        .eq("id", data.itemId)
        .eq("user_id", context.userId);
    }
    return { ok: true };
  });

/* ----------------------------------------------------------------- orders */

export const createOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ note: z.string().max(500).optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    await ensureAccountFor(context.userId, context.claims?.email as string | undefined);
    const db = await admin();
    const { data: cart, error: cartErr } = await db
      .from("cart_items")
      .select("quantity,product:products(id,name,price,product_type,is_refundable,is_active)")
      .eq("user_id", context.userId);
    if (cartErr) throw new Error(cartErr.message);
    if (!cart || cart.length === 0) throw new Error("Your cart is empty");

    // Prices always come from the database, never from the client.
    let itemsSubtotal = 0;
    const items = cart.map((row) => {
      const p = row.product as unknown as {
        id: string;
        name: string;
        price: number;
        product_type: "PHYSICAL" | "DIGITAL";
        is_refundable: boolean;
        is_active: boolean;
      };
      if (!p || !p.is_active) throw new Error("A product in your cart is no longer available");
      const line = Number(p.price) * row.quantity;
      itemsSubtotal += line;
      return {
        product_id: p.id,
        product_name: p.name,
        product_type: p.product_type,
        is_refundable: p.is_refundable,
        unit_price: p.price,
        quantity: row.quantity,
        line_total: line,
      };
    });
    if (itemsSubtotal <= 0) throw new Error("Order total must be greater than zero");
    const { calculateOrderTotals } = await import("./order-pricing.server");
    const { serviceFee, total } = calculateOrderTotals(itemsSubtotal);

    const { data: order, error: orderErr } = await db
      .from("orders")
      .insert({ order_number: orderNumber(), user_id: context.userId, total_amount: total, service_fee: serviceFee, note: data.note?.trim() || null })
      .select()
      .single();
    if (orderErr) throw new Error(orderErr.message);

    const { error: itemsErr } = await db
      .from("order_items")
      .insert(items.map((i) => ({ ...i, order_id: order.id })));
    if (itemsErr) throw new Error(itemsErr.message);

    await db.from("cart_items").delete().eq("user_id", context.userId);
    return { orderId: order.id, orderNumber: order.order_number, total };
  });

export const listOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const getOrder = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: order, error } = await context.supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("id", data.orderId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!order) throw new Error("Order not found");
    const { data: payments } = await context.supabase
      .from("payments")
      .select("*")
      .eq("order_id", order.id)
      .order("created_at", { ascending: false });
    const { data: refunds } = await context.supabase
      .from("refunds")
      .select("*")
      .eq("order_id", order.id)
      .order("requested_at", { ascending: false });
    return { order, payments: payments ?? [], refunds: refunds ?? [] };
  });

/* --------------------------------------------------------------- payments */

export const payOrderWithWallet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await ensureAccountFor(context.userId, context.claims?.email as string | undefined);
    const db = await admin();
    const { data: order, error } = await db.rpc("wallet_pay_order", {
      _user_id: context.userId,
      _order_id: data.orderId,
    });
    if (error) throw new Error(error.message.replace(/^.*ERROR:\s*/, ""));
    return { ok: true, order };
  });

export const createMidtransOrderPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: order, error } = await db
      .from("orders")
      .select("*, order_items(*)")
      .eq("id", data.orderId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!order) throw new Error("Order not found");
    if (order.status !== "PENDING") throw new Error("This order is not awaiting payment");

    const { data: existingPayment, error: existingError } = await db
      .from("payments")
      .select("payment_reference,redirect_url")
      .eq("order_id", order.id)
      .eq("provider", "MIDTRANS")
      .eq("status", "PENDING")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);
    if (existingPayment?.redirect_url) {
      return { reference: existingPayment.payment_reference, redirectUrl: existingPayment.redirect_url };
    }

    const reference = paymentReference("PAY");
    const { createSnapTransaction } = await import("./midtrans.server");
    const { buildOrderPaymentItems } = await import("./order-pricing.server");
    const snap = await createSnapTransaction({
      orderId: reference,
      grossAmount: Number(order.total_amount),
      customer: { email: (context.claims?.email as string) ?? null },
      items: buildOrderPaymentItems(order.order_items.map((i) => ({
        id: i.product_id ?? i.id,
        name: i.product_name,
        price: Number(i.unit_price),
        quantity: i.quantity,
      })), Number(order.service_fee), Number(order.total_amount)),
      finishRedirectUrl: `${new URL(getRequest().url).origin}/orders/${order.id}`,
    });

    const { error: insErr } = await db.from("payments").insert({
      payment_reference: reference,
      user_id: context.userId,
      order_id: order.id,
      purpose: "ORDER",
      provider: "MIDTRANS",
      amount: order.total_amount,
      status: "PENDING",
      snap_token: snap.token,
      redirect_url: snap.redirect_url,
    });
    if (insErr) throw new Error(insErr.message);
    return { reference, redirectUrl: snap.redirect_url };
  });

export const createTopUpPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ amount: z.number().int().min(10000).max(50000000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await ensureAccountFor(context.userId, context.claims?.email as string | undefined);
    const db = await admin();
    const reference = paymentReference("TOP");
    const { createSnapTransaction } = await import("./midtrans.server");
    const snap = await createSnapTransaction({
      orderId: reference,
      grossAmount: data.amount,
      customer: { email: (context.claims?.email as string) ?? null },
      items: [{ id: "topup", name: "Wallet top up", price: data.amount, quantity: 1 }],
      finishRedirectUrl: `${new URL(getRequest().url).origin}/wallet`,
    });
    const { error } = await db.from("payments").insert({
      payment_reference: reference,
      user_id: context.userId,
      purpose: "WALLET_TOPUP",
      provider: "MIDTRANS",
      amount: data.amount,
      status: "PENDING",
      snap_token: snap.token,
      redirect_url: snap.redirect_url,
    });
    if (error) throw new Error(error.message);
    return { reference, redirectUrl: snap.redirect_url };
  });

/** Backend verification: asks Midtrans for the real status and settles it. */
export const verifyPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ reference: z.string().min(4) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: payment } = await db
      .from("payments")
      .select("id,user_id,payment_reference")
      .eq("payment_reference", data.reference)
      .maybeSingle();
    if (!payment || payment.user_id !== context.userId) throw new Error("Payment not found");
    const { fetchTransactionStatus } = await import("./midtrans.server");
    const { applyMidtransOutcome } = await import("./marketplace.server");
    const status = await fetchTransactionStatus(payment.payment_reference);
    return await applyMidtransOutcome(status, { trusted: true });
  });

export const listPayments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("payments")
      .select("*")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

/* ---------------------------------------------------------------- refunds */

// Never select payout_account_encrypted for responses.
const REFUND_COLUMNS =
  "id,refund_reference,order_id,user_id,amount,reason,status,rejection_reason,requested_at,processed_at,completed_at,payout_holder_name,payout_account_last4";

export const requestRefund = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        orderId: z.string().uuid(),
        reason: z.string().max(500).optional(),
        gopayHolder: z.string().trim().min(2).max(120),
        gopayNumber: z
          .string()
          .transform(normalizeGoPayNumber)
          .refine(isValidGoPayNumber, "Nomor GoPay tidak valid. Gunakan format 08, 62, atau +62."),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { encryptAccountNumber } = await import("./payout-crypto.server");
    const encryptedGoPay = await encryptAccountNumber(data.gopayNumber);
    const { data: order } = await db
      .from("orders")
      .select("*, order_items(*)")
      .eq("id", data.orderId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!order) throw new Error("Order not found");
    if (order.completed_at) throw new Error("Pesanan sudah diterima, refund tidak bisa diajukan lagi.");
    if (order.status !== "PAID") throw new Error("Only paid orders can be refunded");

    // Backend-enforced: non-refundable (typically digital) items block refunds.
    const blocked = order.order_items.filter((i) => !i.is_refundable);
    if (blocked.length === order.order_items.length) {
      throw new Error("This order contains only non-refundable items");
    }
    const refundable = order.order_items
      .filter((i) => i.is_refundable)
      .reduce((sum, i) => sum + Number(i.line_total), 0);
    if (refundable <= 0) throw new Error("Nothing on this order is refundable");

    const { data: refund, error } = await db
      .from("refunds")
      .insert({
        refund_reference: paymentReference("REF"),
        order_id: order.id,
        user_id: context.userId,
        amount: refundable,
        reason: data.reason ?? null,
        status: "REQUESTED",
        payout_holder_name: data.gopayHolder,
        payout_account_encrypted: encryptedGoPay,
        payout_account_last4: data.gopayNumber.slice(-4),
      })
      .select(REFUND_COLUMNS)
      .single();
    if (error) {
      if (error.code === "23505") throw new Error("A refund is already in progress for this order");
      throw new Error(error.message);
    }
    return refund;
  });

export const listMyRefunds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("refunds")
      .select(`${REFUND_COLUMNS}, order:orders(order_number,total_amount)`)
      .eq("user_id", context.userId)
      .order("requested_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

/** Operator role must be assigned explicitly by a trusted administrator. */
async function requireOperator(userId: string) {
  const db = await admin();
  const { data: isAdmin } = await db.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (isAdmin) return;
  throw new Error("Operator access required");
}

export const getOperatorQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireOperator(context.userId);
    const db = await admin();
    const { data, error } = await db
      .from("refunds")
      .select(`${REFUND_COLUMNS}, order:orders(order_number,total_amount,status)`)
      .order("requested_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const decideRefund = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        refundId: z.string().uuid(),
        action: z.enum(["APPROVE", "REJECT", "PROCESS", "COMPLETE"]),
        note: z.string().max(500).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireOperator(context.userId);
    const db = await admin();
    const { data: refund } = await db.from("refunds").select("*").eq("id", data.refundId).maybeSingle();
    if (!refund) throw new Error("Refund not found");

    if (data.action === "APPROVE") {
      if (refund.status !== "REQUESTED") throw new Error("Only requested refunds can be approved");
      const { data: r, error } = await db
        .from("refunds")
        .update({ status: "APPROVED", processed_at: new Date().toISOString() })
        .eq("id", refund.id)
        .eq("status", "REQUESTED")
        .select()
        .single();
      if (error) throw new Error(error.message);
      return r;
    }
    if (data.action === "REJECT") {
      if (refund.status !== "REQUESTED") throw new Error("Only requested refunds can be rejected");
      const { data: r, error } = await db
        .from("refunds")
        .update({
          status: "REJECTED",
          rejection_reason: data.note ?? null,
          processed_at: new Date().toISOString(),
        })
        .eq("id", refund.id)
        .eq("status", "REQUESTED")
        .select()
        .single();
      if (error) throw new Error(error.message);
      return r;
    }
    if (data.action === "PROCESS") {
      if (refund.status !== "APPROVED") throw new Error("Only approved refunds can be processed");
      const { data: r, error } = await db
        .from("refunds")
        .update({ status: "PROCESSING" })
        .eq("id", refund.id)
        .eq("status", "APPROVED")
        .select()
        .single();
      if (error) throw new Error(error.message);
      return r;
    }
    // COMPLETE — atomic: credits the wallet and marks the order refunded once.
    const { data: r, error } = await db.rpc("complete_refund", { _refund_id: refund.id });
    if (error) throw new Error(error.message.replace(/^.*ERROR:\s*/, ""));
    return r;
  });

export const getPaymentConfig = createServerFn({ method: "GET" }).handler(async () => {
  const serverKeySet = Boolean(process.env["MIDTRANS_SERVER_KEY"]);
  return {
    configured: serverKeySet,
    isProduction: (process.env["MIDTRANS_IS_PRODUCTION"] ?? "false").toLowerCase() === "true",
  };
});

export const revealRefundAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await requireOperator(context.userId);
    const { data: encrypted, error } = await context.supabase.rpc("admin_reveal_refund_account", { _refund: data.id });
    if (error || !encrypted) throw new Error(error?.message ?? "Account unavailable");
    const { decryptAccountNumber } = await import("./payout-crypto.server");
    return { number: await decryptAccountNumber(encrypted) };
  });
