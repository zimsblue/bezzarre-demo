import { expect, test } from 'bun:test';
import { productReturnId, limitChatText, chatTime } from '../src/lib/chat-ui';
test('kembali dari login hanya menerima id produk bukan tujuan luar', () => {
  expect(productReturnId('00000000-0000-0000-0000-000000000001')).toBe('00000000-0000-0000-0000-000000000001');
  expect(productReturnId('https://example.com')).toBe(null);
  expect(productReturnId('//example.com')).toBe(null);
  expect(productReturnId(null)).toBe(null);
});
test('teks chat dibatasi 500 karakter Unicode', () => {
  expect(Array.from(limitChatText('🐝'.repeat(501))).length).toBe(500);
  expect(limitChatText('a'.repeat(501))).toBe('a'.repeat(500));
});
test('waktu chat memakai WIB', () => { expect(chatTime('2026-12-01T03:11:00Z')).toBe('10.11'); });
