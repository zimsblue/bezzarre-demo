import { describe, expect, test } from "bun:test";
import { buildOrderPaymentItems, calculateOrderTotals } from "../src/lib/order-pricing.server";

describe("buyer order service fee", () => {
  test.each([
    [0, 0], [1, 500], [9_999, 500], [10_000, 1_000],
    [100_000, 1_000], [100_001, 1_500], [500_000, 1_500],
  ])("subtotal %i has fee %i", (subtotal, fee) => {
    expect(calculateOrderTotals(subtotal)).toEqual({
      itemsSubtotal: subtotal, serviceFee: fee, total: subtotal + fee,
    });
  });

  test("rejects invalid or unsafe totals", () => {
    for (const subtotal of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
      expect(() => calculateOrderTotals(subtotal)).toThrow();
    }
  });

  test("fee is charged once across multiple items and quantities", () => {
    const items = [
      { id: "a", name: "A", price: 4_000, quantity: 2 },
      { id: "b", name: "B", price: 2_000, quantity: 1 },
    ];
    const quote = calculateOrderTotals(10_000);
    const details = buildOrderPaymentItems(items, quote.serviceFee, quote.total);
    expect(details).toHaveLength(3);
    expect(details[2]).toEqual({ id: "service-fee", name: "Service fee", price: 1_000, quantity: 1 });
    expect(details.reduce((sum, item) => sum + item.price * item.quantity, 0)).toBe(11_000);
    expect(items).toHaveLength(2);
  });

  test("legacy zero-fee orders retain their original payment items", () => {
    const items = [{ id: "a", name: "A", price: 10_000, quantity: 1 }];
    expect(buildOrderPaymentItems(items, 0, 10_000)).toEqual(items);
  });

  test("fails closed on mismatched Midtrans item totals", () => {
    expect(() => buildOrderPaymentItems([], 500, 10_000)).toThrow();
  });
});