/**
 * Midtrans gateway adapter (server-only).
 *
 * Switching sandbox -> production is purely configuration:
 * set MIDTRANS_IS_PRODUCTION=true and swap the key secrets.
 */

export type MidtransConfig = {
  serverKey: string;
  clientKey: string;
  isProduction: boolean;
  snapBaseUrl: string;
  apiBaseUrl: string;
};

export function getMidtransConfig(): MidtransConfig {
  const serverKey = process.env["MIDTRANS_SERVER_KEY"];
  const clientKey = process.env["MIDTRANS_CLIENT_KEY"] ?? "";
  const isProduction = (process.env["MIDTRANS_IS_PRODUCTION"] ?? "false").toLowerCase() === "true";
  if (!serverKey) {
    throw new Error("MIDTRANS_SERVER_KEY is not configured");
  }
  return {
    serverKey,
    clientKey,
    isProduction,
    snapBaseUrl: isProduction
      ? "https://app.midtrans.com/snap/v1"
      : "https://app.sandbox.midtrans.com/snap/v1",
    apiBaseUrl: isProduction ? "https://api.midtrans.com/v2" : "https://api.sandbox.midtrans.com/v2",
  };
}

function authHeader(serverKey: string) {
  return `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`;
}

export type SnapItem = { id: string; name: string; price: number; quantity: number };

export async function createSnapTransaction(params: {
  orderId: string;
  grossAmount: number;
  customer: { email?: string | null; firstName?: string | null };
  items: SnapItem[];
  finishRedirectUrl?: string;
}): Promise<{ token: string; redirect_url: string }> {
  const cfg = getMidtransConfig();
  const res = await fetch(`${cfg.snapBaseUrl}/transactions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: authHeader(cfg.serverKey),
    },
    body: JSON.stringify({
      transaction_details: { order_id: params.orderId, gross_amount: params.grossAmount },
      item_details: params.items.map((i) => ({
        id: i.id,
        name: i.name.slice(0, 50),
        price: i.price,
        quantity: i.quantity,
      })),
      customer_details: {
        first_name: params.customer.firstName ?? "Customer",
        email: params.customer.email ?? undefined,
      },
      ...(params.finishRedirectUrl ? { callbacks: { finish: params.finishRedirectUrl } } : {}),
    }),
  });
  const json = (await res.json()) as Record<string, unknown>;
  if (!res.ok || !json["token"]) {
    throw new Error(
      `Midtrans error: ${JSON.stringify(json["error_messages"] ?? json).slice(0, 300)}`,
    );
  }
  return { token: String(json["token"]), redirect_url: String(json["redirect_url"]) };
}

export type MidtransStatus = {
  order_id: string;
  transaction_status: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
  transaction_id?: string;
  payment_type?: string;
  fraud_status?: string;
  [k: string]: unknown;
};

export class MidtransTransactionNotFoundError extends Error {
  constructor() {
    super("Transaction not found at Midtrans");
    this.name = "MidtransTransactionNotFoundError";
  }
}

/** Ask Midtrans directly — the authoritative check used for verification. */
export async function fetchTransactionStatus(orderId: string): Promise<MidtransStatus> {
  const cfg = getMidtransConfig();
  const res = await fetch(`${cfg.apiBaseUrl}/${encodeURIComponent(orderId)}/status`, {
    headers: { Accept: "application/json", Authorization: authHeader(cfg.serverKey) },
  });
  const json = (await res.json()) as MidtransStatus;
  if (res.status === 404 || json.status_code === "404") {
    throw new MidtransTransactionNotFoundError();
  }
  if (!json.order_id) throw new Error("Transaction not found at Midtrans");
  return json;
}

/** SHA-512(order_id + status_code + gross_amount + server_key) */
export async function verifySignature(payload: MidtransStatus): Promise<boolean> {
  const cfg = getMidtransConfig();
  const raw = `${payload.order_id}${payload.status_code ?? ""}${payload.gross_amount ?? ""}${cfg.serverKey}`;
  const digest = await crypto.subtle.digest("SHA-512", new TextEncoder().encode(raw));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const provided = (payload.signature_key ?? "").toLowerCase();
  if (provided.length !== hex.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ provided.charCodeAt(i);
  return diff === 0;
}

export type SettledOutcome = "PAID" | "PENDING" | "FAILED" | "EXPIRED" | "CANCELLED";

export function mapTransactionStatus(payload: MidtransStatus): SettledOutcome {
  const s = payload.transaction_status;
  const fraud = payload.fraud_status;
  if (s === "capture") return fraud === "deny" ? "FAILED" : "PAID";
  if (s === "settlement") return "PAID";
  if (s === "pending") return "PENDING";
  if (s === "deny") return "FAILED";
  if (s === "expire") return "EXPIRED";
  if (s === "cancel") return "CANCELLED";
  if (s === "refund" || s === "partial_refund") return "PAID";
  return "PENDING";
}
