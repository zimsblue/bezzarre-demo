import { expect, test } from "bun:test";
import { assertAdmin } from "../src/lib/admin-check";

function fakeClient(row) {
  const calls = { tables: [], filters: [], rpc: 0 };
  const q = {
    select: () => q,
    eq: (c, v) => { calls.filters.push([c, v]); return q; },
    maybeSingle: async () => ({ data: row, error: null }),
  };
  return { calls, client: { from: (t) => { calls.tables.push(t); return q; }, rpc: () => { calls.rpc++; } } };
}

test("cek admin hanya membaca baris peran milik pemanggil", async () => {
  const { calls, client } = fakeClient({ role: "admin" });
  await assertAdmin("user-1", client);
  expect(calls.tables).toEqual(["user_roles"]);
  expect(calls.filters).toEqual([["user_id", "user-1"], ["role", "admin"]]);
  expect(calls.rpc).toBe(0);
});

test("tanpa baris admin ditolak", async () => {
  const { client } = fakeClient(null);
  await expect(assertAdmin("user-1", client)).rejects.toThrow("Administrator access required");
});
