import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

// Exercise the real queue body against transaction-local tables; never touch user funds.
const queue = readFileSync(new URL('../drizzle/migrations/0013_disambiguate_payout_queue_daily_amount.sql', import.meta.url), 'utf8')
  .split('REVOKE EXECUTE')[0].replaceAll('public.', 'pg_temp.');
const fixture = `
BEGIN;
CREATE TEMP TABLE seller_balances (seller_id uuid, available_balance bigint);
CREATE TEMP TABLE seller_payout_profiles (seller_id uuid, verification_status text, account_changed_at timestamptz);
CREATE TEMP TABLE seller_payout_policy (id boolean, minimum_amount bigint, maximum_amount bigint, daily_limit bigint, cooldown_hours integer);
CREATE TEMP TABLE withdrawal_requests (seller_id uuid, amount bigint, status text, created_at timestamptz DEFAULT now());
INSERT INTO seller_payout_policy VALUES (true,1000,500000,1000000,48);
INSERT INTO seller_balances VALUES ('00000000-0000-0000-0000-000000000001',10000);
INSERT INTO seller_payout_profiles VALUES ('00000000-0000-0000-0000-000000000001','verified',now()-interval '49 hours');
CREATE FUNCTION pg_temp.request_seller_withdrawal(s uuid,a bigint,k uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF s='00000000-0000-0000-0000-000000000002' THEN RAISE EXCEPTION 'fixture failure'; END IF;
 INSERT INTO pg_temp.withdrawal_requests(seller_id,amount,status) VALUES(s,a,'pending');
 UPDATE pg_temp.seller_balances SET available_balance=available_balance-a WHERE seller_id=s;
END $$;
${queue}
`;
function check(setup, assertion) {
  const result = spawnSync('psql', ['-X', '-v', 'ON_ERROR_STOP=1', '-q'], {
    input: `${fixture}\n${setup}\nDO $$ BEGIN IF NOT (${assertion}) THEN RAISE EXCEPTION 'Queue rule failed'; END IF; END $$;\nROLLBACK;`,
    encoding: 'utf8',
  });
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
}
describe('automatic seller payout queue', () => {
  test('configured release period is zero days', () => {
    const result = spawnSync('psql', ['-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', 'SELECT release_days FROM public.seller_payout_policy WHERE id=true'], { encoding: 'utf8' });
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('0');
  });
  test('configured minimum is Rp1,000', () => {
    const result = spawnSync('psql', ['-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', 'SELECT minimum_amount FROM public.seller_payout_policy WHERE id=true'], { encoding: 'utf8' });
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('1000');
  });
  test('payout cooldown is removed', () => {
    const result = spawnSync('psql', ['-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', 'SELECT cooldown_hours FROM public.seller_payout_policy WHERE id=true'], { encoding: 'utf8' });
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('0');
  });
  test('only service role can execute queue RPC', () => {
    const result = spawnSync('psql', ['-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', "SELECT has_function_privilege('anon','public.queue_matured_seller_payouts()','EXECUTE'), has_function_privilege('authenticated','public.queue_matured_seller_payouts()','EXECUTE'), has_function_privilege('service_role','public.queue_matured_seller_payouts()','EXECUTE')"], { encoding: 'utf8' });
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('f|f|t');
  });
  test('minimum Rp1,000 is included', () => check('UPDATE seller_balances SET available_balance=1000;', 'pg_temp.queue_matured_seller_payouts()=1'));
  test('below Rp1,000 is skipped', () => check('UPDATE seller_balances SET available_balance=999;', 'pg_temp.queue_matured_seller_payouts()=0'));
  test('unverified profile is skipped', () => check("UPDATE seller_payout_profiles SET verification_status='unverified';", 'pg_temp.queue_matured_seller_payouts()=0'));
  test('missing profile is skipped', () => check('DELETE FROM seller_payout_profiles;', 'pg_temp.queue_matured_seller_payouts()=0'));
  test('48-hour cooldown is respected', () => check("UPDATE seller_payout_profiles SET account_changed_at=now()-interval '47 hours';", 'pg_temp.queue_matured_seller_payouts()=0'));
  for (const status of ['pending','approved','processing']) {
    test(`${status} request blocks a new queue`, () => check(`INSERT INTO withdrawal_requests(seller_id,amount,status) SELECT seller_id,1000,'${status}' FROM seller_balances;`, 'pg_temp.queue_matured_seller_payouts()=0'));
  }
  test('per-request maximum is Rp500,000', () => check('UPDATE seller_balances SET available_balance=900000; SELECT pg_temp.queue_matured_seller_payouts();', '(SELECT amount=500000 FROM withdrawal_requests)'));
  test('remaining daily limit determines amount', () => check("UPDATE seller_balances SET available_balance=500000; INSERT INTO withdrawal_requests(seller_id,amount,status) SELECT seller_id,999000,'paid' FROM seller_balances; SELECT pg_temp.queue_matured_seller_payouts();", "(SELECT amount=1000 FROM withdrawal_requests WHERE status='pending')"));
  test('rejected and failed do not count toward daily limit', () => check("INSERT INTO withdrawal_requests(seller_id,amount,status) SELECT seller_id,1000000,s FROM seller_balances CROSS JOIN (VALUES ('rejected'),('failed')) v(s);", 'pg_temp.queue_matured_seller_payouts()=1'));
  test('previous Jakarta day does not count', () => check("INSERT INTO withdrawal_requests(seller_id,amount,status,created_at) SELECT seller_id,1000000,'paid',(date_trunc('day',now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta')-interval '1 second' FROM seller_balances;", 'pg_temp.queue_matured_seller_payouts()=1'));
  test('rerun does not duplicate active request', () => check('SELECT pg_temp.queue_matured_seller_payouts();', 'pg_temp.queue_matured_seller_payouts()=0 AND (SELECT count(*)=1 FROM withdrawal_requests)'));
  test('one seller failure does not stop others', () => check("INSERT INTO seller_balances VALUES ('00000000-0000-0000-0000-000000000002',10000),('00000000-0000-0000-0000-000000000003',10000); INSERT INTO seller_payout_profiles SELECT seller_id,'verified',now()-interval '49 hours' FROM seller_balances WHERE seller_id<>'00000000-0000-0000-0000-000000000001';", 'pg_temp.queue_matured_seller_payouts()=2'));
});