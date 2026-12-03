import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";

test("saving GoPay ensures the profile row before the upsert", () => {
  const s = readFileSync("src/lib/payout.functions.ts", "utf8");
  const save = s.slice(s.indexOf("export const savePayoutProfile"), s.indexOf("export const requestWithdrawal"));
  expect(save.indexOf("ensureAccountForUser(")).toBeGreaterThan(-1);
  expect(save.indexOf("ensureAccountForUser(")).toBeLessThan(save.indexOf("seller_payout_profiles"));
});
