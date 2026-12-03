/** Sandbox-only Iris boundary. Never use Snap keys or production endpoints. */
export function irisSandboxConfigured() {
  return Boolean(process.env['MIDTRANS_IRIS_SANDBOX_API_KEY'] && process.env['MIDTRANS_IRIS_SANDBOX_MERCHANT_KEY'] && process.env['MIDTRANS_IS_PRODUCTION'] === 'false');
}

const SANDBOX = 'https://app.sandbox.midtrans.com/iris/api/v1';
const BANK_CODES = new Set(['bca','bni','bri','mandiri','cimb','permata','danamon','btn','bsi']);

function irisAuth() {
  if (process.env['MIDTRANS_IS_PRODUCTION'] !== 'false') throw new Error('Production payouts are disabled');
  const key = process.env['MIDTRANS_IRIS_SANDBOX_API_KEY'];
  const merchant = process.env['MIDTRANS_IRIS_SANDBOX_MERCHANT_KEY'];
  if (!key || !merchant) throw new Error('Iris Sandbox credentials are incomplete');
  if (/prod(uction)?/i.test(key) || /prod(uction)?/i.test(merchant) || !SANDBOX.includes('.sandbox.')) throw new Error('Production Iris credentials or URL refused');
  return { key, merchant };
}

export async function createIrisPayout(input: { bank: string; name: string; account: string; amount: number; reference: string; email: string }) {
  const { key } = irisAuth();
  if (!BANK_CODES.has(input.bank) || !Number.isSafeInteger(input.amount) || input.amount <= 0 || !/^[0-9]{6,24}$/.test(input.account)) throw new Error('Invalid payout destination or amount');
  const response = await fetch(`${SANDBOX}/payouts`, {
    method: 'POST', headers: { Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}`, 'Content-Type': 'application/json', Accept: 'application/json', 'X-Idempotency-Key': input.reference },
    body: JSON.stringify({ payouts: [{ beneficiary_name: input.name, beneficiary_account: input.account, beneficiary_bank: input.bank, beneficiary_email: input.email, amount: String(input.amount), notes: input.reference }] }),
  });
  if (!response.ok) throw new Error(`Iris Sandbox rejected payout (${response.status})`);
  const body: unknown = await response.json();
  const payout = (body as { payouts?: Array<{ reference_no?: unknown; status?: unknown }> }).payouts?.[0];
  if (typeof payout?.reference_no !== 'string' || !['queued','processed'].includes(String(payout.status))) throw new Error('Unexpected Iris Sandbox response; reconcile manually before retry');
  return { reference: payout.reference_no, status: payout.status };
}

export async function verifyIrisNotification(body: string, signature: string | null): Promise<boolean> {
  const merchantKey = process.env['MIDTRANS_IRIS_SANDBOX_MERCHANT_KEY'];
  if (!merchantKey || !signature || !/^[a-f0-9]{128}$/i.test(signature)) return false;
  const digest = await crypto.subtle.digest('SHA-512', new TextEncoder().encode(body + merchantKey));
  const expected = new Uint8Array(digest);
  const provided = Uint8Array.from(signature.match(/.{2}/g) ?? [], (byte) => parseInt(byte, 16));
  if (provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= (expected[i] ?? 0) ^ (provided[i] ?? 0);
  return diff === 0;
}
