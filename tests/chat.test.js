import { describe, expect, test, mock } from 'bun:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { assertParticipant, validateDisplayName, validateMessage, publicProfile } from '../src/lib/chat-rules';

const queryCalls = [];
mock.module('../src/integrations/supabase/client.server', () => ({ supabaseAdmin: {
  from(table) {
    queryCalls.push(['table', table]);
    return { select(columns) {
      queryCalls.push(['columns', columns]);
      return { async in(column, ids) {
        queryCalls.push(['filter', column, ids]);
        return { data: [{ id: 'profile-1', display_name: 'Nama', email: 'private@example.test' }], error: null };
      } };
    } };
  },
} }));
const { readPublicProfiles } = await import('../src/lib/chat.server');

const sql = readFileSync('drizzle/migrations/0017_buyer_seller_chat.sql', 'utf8');
// The test role cannot access managed auth; simulate auth.uid only inside pg_temp.
const migration = sql.replaceAll('public.', 'pg_temp.')
  .replaceAll('auth.uid()', 'pg_temp.chat_test_uid()')
  .replaceAll('TO authenticated USING', 'TO PUBLIC USING');
const buyer = '00000000-0000-0000-0000-000000000001';
const seller = '00000000-0000-0000-0000-000000000002';
const stranger = '00000000-0000-0000-0000-000000000003';
const conversation = '00000000-0000-0000-0000-000000000004';
const fixture = `BEGIN;
CREATE TEMP TABLE profiles(id uuid PRIMARY KEY);
CREATE TEMP TABLE products(id uuid PRIMARY KEY);
CREATE FUNCTION pg_temp.chat_test_uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
${migration}
INSERT INTO profiles VALUES('${buyer}'),('${seller}'),('${stranger}');
INSERT INTO products VALUES('${conversation}');
INSERT INTO conversations(id,product_id,buyer_id,seller_id) VALUES('${conversation}','${conversation}','${buyer}','${seller}');
`;
function check(statements) {
  const result = spawnSync('psql', ['-X', '-v', 'ON_ERROR_STOP=1', '-q'], {
    input: `${fixture}\n${statements}\nROLLBACK;`, encoding: 'utf8', timeout: 15000,
  });
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
}
function send(body, user = buyer) { return `SELECT pg_temp.send_chat_message('${user}','${conversation}',${body});`; }
function refuses(statement, message) {
  return `DO $$ BEGIN BEGIN ${statement} RAISE EXCEPTION 'expected refusal'; EXCEPTION WHEN OTHERS THEN IF SQLERRM <> '${message}' THEN RAISE; END IF; END; END $$;`;
}

describe('aturan chat', () => {
  test('menerima 500 karakter setelah trim dan menolak 501', () => {
    expect(validateMessage('  ' + 'a'.repeat(500) + '  ')).toBe('a'.repeat(500));
    expect(() => validateMessage('a'.repeat(501))).toThrow('500');
  });
  test('menghitung emoji sebagai karakter dan menolak pesan kosong', () => {
    expect(validateMessage('🐝'.repeat(500))).toBe('🐝'.repeat(500));
    expect(() => validateMessage('🐝'.repeat(501))).toThrow('500');
    expect(() => validateMessage(' \n\t ')).toThrow('1 sampai 500');
  });
  test('hanya kedua peserta diterima', () => {
    const row = { buyer_id: buyer, seller_id: seller };
    assertParticipant(row, buyer); assertParticipant(row, seller);
    expect(() => assertParticipant(row, stranger)).toThrow('Percakapan tidak ditemukan');
    expect(() => assertParticipant(null, buyer)).toThrow('Percakapan tidak ditemukan');
  });
  test('nama tampilan menerima 2 sampai 40 karakter setelah trim', () => {
    expect(validateDisplayName('  Ab  ')).toBe('Ab');
    expect(validateDisplayName('a'.repeat(40))).toBe('a'.repeat(40));
    expect(() => validateDisplayName('a')).toThrow('2 sampai 40');
    expect(() => validateDisplayName('a'.repeat(41))).toThrow('2 sampai 40');
  });
  test('nama tampilan menolak @', () => {
    expect(() => validateDisplayName('nama@kampus')).toThrow('tidak boleh mengandung @');
  });
  test('profil publik tidak mengembalikan email meski input memilikinya', async () => {
    queryCalls.length = 0;
    expect(await readPublicProfiles(['profile-1'])).toEqual([{ id: 'profile-1', display_name: 'Nama' }]);
    expect(queryCalls).toEqual([['table','profiles'],['columns','id,display_name'],['filter','id',['profile-1']]]);
    expect(publicProfile({ id: '1', display_name: null, email: 'secret' })).toEqual({ id: '1', display_name: null });
  });
  test('profil publik membatasi 50 id', async () => {
    await expect(readPublicProfiles(Array(51).fill('1'))).rejects.toThrow('50');
    expect(await readPublicProfiles([])).toEqual([]);
  });
  test('pengiriman database menerima 500 karakter dan menolak 501', () => check(
    send("repeat('x',500)") + refuses(send("repeat('x',501)"), 'Pesan harus berisi 1 sampai 500 karakter.')
  ));
  test('20 pesan per menit diterima dan pesan ke-21 ditolak', () => check(
    `DO $$ BEGIN FOR i IN 1..20 LOOP PERFORM pg_temp.send_chat_message('${buyer}','${conversation}','pesan'); END LOOP; END $$;` +
    refuses(send("'pesan ke-21'"), 'Maksimal 20 pesan per menit. Coba lagi nanti.') +
    `DO $$ BEGIN IF (SELECT count(*) FROM messages)<>20 THEN RAISE EXCEPTION 'wrong count'; END IF; END $$;`
  ));
  test('batas berlaku lintas percakapan tetapi terpisah antar pengirim', () => check(
    `INSERT INTO conversations(id,product_id,buyer_id,seller_id) VALUES('${stranger}','${conversation}','${seller}','${buyer}');
     INSERT INTO messages(conversation_id,sender_id,body) SELECT '${stranger}','${buyer}','lain' FROM generate_series(1,20);` +
    refuses(send("'baru'"), 'Maksimal 20 pesan per menit. Coba lagi nanti.') + send("'balasan'", seller)
  ));
  test('pesan yang lebih tua dari 60 detik tidak dihitung', () => check(
    `INSERT INTO messages(conversation_id,sender_id,body,created_at) SELECT '${conversation}','${buyer}','lama',now()-interval '61 seconds' FROM generate_series(1,20);` + send("'baru'")
  ));
  test('pengiriman database menolak bukan peserta', () => check(
    refuses(send("'tidak boleh'", stranger), 'Percakapan tidak ditemukan.')
  ));
  test('hanya read_at boleh diperbarui dan last_message_at ikut berubah saat kirim', () => check(
    send("'pesan'") + `UPDATE messages SET read_at=now();` +
    refuses("UPDATE messages SET body='edit';", 'Hanya tanda dibaca yang boleh diubah.') +
    refuses(`UPDATE messages SET sender_id='${seller}';`, 'Hanya tanda dibaca yang boleh diubah.') +
    `DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE m.created_at=c.last_message_at AND m.read_at IS NOT NULL) THEN RAISE EXCEPTION 'missing state'; END IF; END $$;`
  ));
  test('pesan percakapan dan laporan tidak dapat dihapus', () => check(
    send("'pesan'") + `INSERT INTO message_reports(conversation_id,reporter_id,reason,note) VALUES('${conversation}','${buyer}','spam','laporan');` +
    refuses('DELETE FROM messages;', 'Riwayat chat tidak boleh dihapus.') +
    refuses('DELETE FROM conversations;', 'Riwayat chat tidak boleh dihapus.') +
    refuses('DELETE FROM message_reports;', 'Riwayat chat tidak boleh dihapus.')
  ));
  test('catatan laporan maksimal 500 karakter dan alasan terbatas', () => check(
    `INSERT INTO message_reports(conversation_id,reporter_id,reason,note) VALUES('${conversation}','${buyer}','spam',repeat('x',500));
     DO $$ BEGIN
       BEGIN INSERT INTO message_reports(conversation_id,reporter_id,reason,note) VALUES('${conversation}','${seller}','spam',repeat('x',501)); RAISE EXCEPTION 'expected check'; EXCEPTION WHEN check_violation THEN NULL; END;
       BEGIN INSERT INTO message_reports(conversation_id,reporter_id,reason) VALUES('${conversation}','${seller}','invalid'); RAISE EXCEPTION 'expected check'; EXCEPTION WHEN check_violation THEN NULL; END;
     END $$;`
  ));
  test('alur kirim baca dan tanda dibaca dengan filter peserta', () => check(
    send("'pesan pembeli'") +
    `SELECT set_config('request.jwt.claim.sub','${seller}',true);
     DO $$ BEGIN IF (SELECT count(*) FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE (c.buyer_id=pg_temp.chat_test_uid() OR c.seller_id=pg_temp.chat_test_uid()) AND m.read_at IS NULL AND m.sender_id<>'${seller}')<>1 THEN RAISE EXCEPTION 'missing unread'; END IF; END $$;
     UPDATE messages SET read_at=now() WHERE conversation_id='${conversation}' AND sender_id<>'${seller}' AND read_at IS NULL;
     DO $$ BEGIN IF (SELECT count(*) FROM messages WHERE read_at IS NULL)<>0 THEN RAISE EXCEPTION 'still unread'; END IF; END $$;
     SELECT set_config('request.jwt.claim.sub','${stranger}',true);
     DO $$ BEGIN IF (SELECT count(*) FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.buyer_id=pg_temp.chat_test_uid() OR c.seller_id=pg_temp.chat_test_uid())<>0 OR (SELECT count(*) FROM conversations WHERE buyer_id=pg_temp.chat_test_uid() OR seller_id=pg_temp.chat_test_uid())<>0 THEN RAISE EXCEPTION 'privacy leak'; END IF; END $$;`
  ));
});
