import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { isValidGoPayNumber, normalizeGoPayNumber } from './gopay';
import { assertAdmin } from './admin-check';

export const getPayoutOverview = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [profile, withdrawals, balance, audit, policy] = await Promise.all([
      context.supabase.from('seller_payout_profiles').select('seller_id,bank_code,account_holder_name,account_last4,verification_status,account_changed_at').eq('seller_id', context.userId).maybeSingle(),
      context.supabase.from('withdrawal_requests').select('id,amount,fee,status,bank_code,account_last4,created_at,completed_at,failure_reason').eq('seller_id', context.userId).order('created_at', { ascending: false }).limit(50),
      context.supabase.from('seller_balances').select('available_balance,held_balance,withdrawal_reserved').eq('seller_id', context.userId).maybeSingle(),
      context.supabase.from('seller_payout_profile_audit').select('id,action,old_bank_code,new_bank_code,old_last4,new_last4,created_at').eq('seller_id', context.userId).order('created_at', { ascending: false }).limit(20),
      context.supabase.from('seller_payout_policy').select('release_days,minimum_amount,maximum_amount,daily_limit,cooldown_hours').eq('id',true).single(),
    ]);
    for (const result of [profile, withdrawals, balance, audit, policy]) if (result.error) throw new Error(result.error.message);
    return { profile: profile.data, withdrawals: withdrawals.data ?? [], balance: balance.data, audit: audit.data ?? [], policy: policy.data };
  });

export const savePayoutProfile = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({
    holder: z.string().trim().min(2).max(120),
    accountNumber: z.string().transform(normalizeGoPayNumber).refine(isValidGoPayNumber, 'Nomor GoPay tidak valid. Gunakan format 08, 62, atau +62.'),
  }).parse(data))
  .handler(async ({ context, data }) => {
    const { ensureAccountForUser } = await import('./account.server');
    try { await ensureAccountForUser(context.userId, context.claims?.email as string | undefined); }
    catch { throw new Error('Akun belum siap. Muat ulang halaman lalu coba simpan lagi.'); }
    const { encryptAccountNumber } = await import('./payout-crypto.server');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: active, error: activeError } = await supabaseAdmin.from('withdrawal_requests')
      .select('id').eq('seller_id', context.userId).in('status', ['pending','approved','processing']).limit(1);
    if (activeError) throw new Error(activeError.message);
    if (active?.length) throw new Error('Wait for your open withdrawal to finish before changing payout details');
    const encrypted = await encryptAccountNumber(data.accountNumber);
    const { error } = await supabaseAdmin.from('seller_payout_profiles').upsert({
      seller_id: context.userId, bank_code: 'GOPAY', account_holder_name: data.holder,
      account_number_encrypted: encrypted, account_last4: data.accountNumber.slice(-4), verification_status: 'unverified',
    }, { onConflict: 'seller_id' });
    if (error) throw new Error(error.message);
    return { saved: true };
  });

export const requestWithdrawal = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ amount: z.number().int().positive(), key: z.string().uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: result, error } = await supabaseAdmin.rpc('request_seller_withdrawal', {
      _seller: context.userId, _amount: data.amount, _key: data.key,
    });
    if (error) throw new Error(error.message);
    return { id: result.id, status: result.status };
  });

export const runPayoutQueue = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    try { await assertAdmin(context.userId, context.supabase); }
    catch { throw new Error('Hanya admin yang dapat membuat antrean transfer.'); }
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: count, error } = await supabaseAdmin.rpc('queue_matured_seller_payouts');
    if (error) throw new Error('Antrean transfer belum bisa dibuat. Coba lagi.');
    return { count: count ?? 0 };
  });

export const getWithdrawalQueue = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId, context.supabase);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data, error } = await supabaseAdmin.from('withdrawal_requests')
      .select('id,seller_id,amount,fee,status,bank_code,account_last4,created_at,approved_at,failure_reason')
      .order('created_at', { ascending: false }).limit(100);
    if (error) throw new Error(error.message);
    const profiles = await supabaseAdmin.from('seller_payout_profiles').select('seller_id,bank_code,account_holder_name,account_last4,verification_status').order('created_at', { ascending: false }).limit(100);
    if (profiles.error) throw new Error(profiles.error.message);
    const policy = await supabaseAdmin.from('seller_payout_policy').select('release_days').eq('id', true).single();
    if (policy.error) throw new Error(policy.error.message);
    return { requests: data ?? [], profiles: profiles.data ?? [], releaseDays: Number(policy.data?.release_days ?? 0), irisConfigured: (await import('./iris.server')).irisSandboxConfigured() };
  });

export const reviewWithdrawal = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid(), action: z.enum(['approve','reject']), reason: z.string().max(300).optional() }).parse(data))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId, context.supabase);
    const { data: result, error } = await context.supabase.rpc('admin_payout_action', { _id: data.id, _action: data.action });
    if (error) throw new Error(error.message);
    return { id: result.id, status: result.status };
  });

export const verifyPayoutAccount = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ sellerId: z.string().uuid(), status: z.enum(['verified','rejected']) }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId, context.supabase);
    const { error } = await context.supabase.rpc('admin_verify_payout_profile', { _seller: data.sellerId, _status: data.status });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const revealPayoutAccount = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId, context.supabase);
    const { data: encrypted, error } = await context.supabase.rpc('admin_reveal_payout_account', { _withdrawal: data.id });
    if (error || !encrypted) throw new Error(error?.message ?? 'Account unavailable');
    const { decryptAccountNumber } = await import('./payout-crypto.server');
    return { number: await decryptAccountNumber(encrypted) };
  });

export const markWithdrawalPaid = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), reference: z.string().trim().min(3).max(120) }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId, context.supabase);
    const { data: result, error } = await context.supabase.rpc('admin_payout_action', { _id: data.id, _action: 'paid', _reference: data.reference });
    if (error) throw new Error(error.message);
    return { id: result.id, status: result.status };
  });

export const confirmOrderCompletion = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { data: completedAt, error } = await context.supabase.rpc('confirm_order_completion', { _order: data.orderId });
    if (error) throw new Error(error.message);
    return { completedAt };
  });

export const openOrderDispute = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ orderId: z.string().uuid(), reason: z.string().trim().min(10).max(1000) }).parse(d))
  .handler(async ({ context, data }) => {
    const { ensureAccountForUser } = await import('./account.server');
    try { await ensureAccountForUser(context.userId, context.claims?.email as string | undefined); }
    catch { throw new Error('Akun belum siap. Muat ulang halaman lalu coba lagi.'); }
    const { data: order, error: orderError } = await context.supabase.from('orders').select('completed_at').eq('id', data.orderId).eq('user_id', context.userId).maybeSingle();
    if (orderError) throw new Error(orderError.message);
    if (order?.completed_at) throw new Error('Pesanan sudah diterima, komplain tidak bisa diajukan lagi.');
    const { error } = await context.supabase.from('order_disputes').insert({ order_id: data.orderId, user_id: context.userId, reason: data.reason });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const dispatchIrisPayout = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId, context.supabase);
    const iris = await import('./iris.server');
    if (!iris.irisSandboxConfigured()) throw new Error('Iris Sandbox credentials missing or production mode active');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: request, error: claimError } = await context.supabase.rpc('admin_claim_iris_payout', { _id: data.id });
    if (claimError) throw new Error(claimError.message);
    const { data: encrypted, error: accountError } = await context.supabase.rpc('admin_reveal_payout_account', { _withdrawal: data.id });
    if (accountError || !encrypted) throw new Error(accountError?.message ?? 'Account unavailable');
    const { data: profile, error: profileError } = await supabaseAdmin.from('seller_payout_profiles').select('account_holder_name').eq('seller_id', request.seller_id).single();
    if (profileError) throw new Error(profileError.message);
    const { decryptAccountNumber } = await import('./payout-crypto.server');
    const number = await decryptAccountNumber(encrypted);
    // A claimed request is deliberately not retried automatically: a network timeout may have created a payout.
    const payout = await iris.createIrisPayout({ bank: request.bank_code, name: profile.account_holder_name, account: number, amount: request.amount-request.fee, reference: request.idempotency_key, email: '' });
    const { error: attachError } = await context.supabase.rpc('admin_attach_iris_reference', { _id: request.id, _reference: payout.reference });
    if (attachError) throw new Error('Payout submitted; reference reconciliation required before any retry');
    return { status: 'processing' };
  });
