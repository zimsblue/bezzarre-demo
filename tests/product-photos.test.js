import { describe, expect, test } from "bun:test";
import { validateProductPhotoPaths } from "../src/lib/product-photos";
const me = "11111111-1111-1111-1111-111111111111";
const other = "22222222-2222-2222-2222-222222222222";
const f = (u, ext = "jpg", n = "a") => `${u}/${n.repeat(8)}-aaaa-aaaa-aaaa-aaaaaaaaaaaa.${ext}`;
describe("foto produk", () => {
  test("menolak folder pengguna lain", () => expect(() => validateProductPhotoPaths(me, [f(other)])).toThrow("Foto tidak valid."));
  test("menolak lebih dari 4 foto", () => expect(() => validateProductPhotoPaths(me, ["a", "b", "c", "d", "e"].map(n => f(me, "jpg", n)))).toThrow("Foto tidak valid."));
  test("menolak ekstensi salah", () => expect(() => validateProductPhotoPaths(me, [f(me, "gif")])).toThrow("Foto tidak valid."));
  test("menerima daftar valid sesuai urutan", () => {
    const list = [f(me, "png", "b"), f(me, "JPG", "a"), f(me, "webp", "c")];
    expect(validateProductPhotoPaths(me, list)).toEqual(list);
  });
  test("menolak duplikat", () => expect(() => validateProductPhotoPaths(me, [f(me), f(me)])).toThrow("Foto tidak valid."));
});
