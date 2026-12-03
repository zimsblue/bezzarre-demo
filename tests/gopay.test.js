import { describe, expect, test } from "bun:test";
import { isValidGoPayNumber, normalizeGoPayNumber } from "../src/lib/gopay";

describe("nomor GoPay", () => {
  test("menghapus spasi dan tanda hubung", () => {
    expect(normalizeGoPayNumber("+62 812-3456-7890")).toBe("+6281234567890");
  });

  test.each([
    "0812345678",
    "08123456789012",
    "6281234567890",
    "+6281234567890",
  ])("menerima format nomor %s", (number) => {
    expect(isValidGoPayNumber(normalizeGoPayNumber(number))).toBe(true);
  });

  test.each([
    "0712345678",
    "081234567",
    "081234567890123",
    "0812abcd5678",
    "+1081234567890",
  ])("menolak format nomor %s", (number) => {
    expect(isValidGoPayNumber(normalizeGoPayNumber(number))).toBe(false);
  });
});
