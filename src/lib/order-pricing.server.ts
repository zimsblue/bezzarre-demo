// Shared exclusively by server handlers: checkout quotes and persisted orders
// must use exactly the same fee policy.
const SERVICE_FEE_TIERS = [
  { maximum: 9_999, fee: 500 },
  { maximum: 100_000, fee: 1_000 },
  { maximum: Infinity, fee: 1_500 },
] as const;

export function calculateOrderTotals(itemsSubtotal: number) {
  if (!Number.isSafeInteger(itemsSubtotal) || itemsSubtotal < 0) {
    throw new Error("Invalid items subtotal");
  }
  const serviceFee = itemsSubtotal === 0
    ? 0
    : (SERVICE_FEE_TIERS.find((tier) => itemsSubtotal <= tier.maximum)?.fee ?? 0);
  const total = itemsSubtotal + serviceFee;
  if (!Number.isSafeInteger(total)) throw new Error("Invalid order total");
  return { itemsSubtotal, serviceFee, total };
}

type PaymentItem = { id: string; name: string; price: number; quantity: number };

export function buildOrderPaymentItems(items: PaymentItem[], serviceFee: number, total: number) {
  const details = [...items];
  if (serviceFee > 0) {
    details.push({ id: "service-fee", name: "Service fee", price: serviceFee, quantity: 1 });
  }
  if (details.reduce((sum, item) => sum + item.price * item.quantity, 0) !== total) {
    throw new Error("Order payment details do not match the order total");
  }
  return details;
}