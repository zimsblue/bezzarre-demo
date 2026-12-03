import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

export type FundNotification = { id: string; at: string; message: string };

const ACTIVE_REFUND = ['REQUESTED', 'APPROVED', 'PROCESSING', 'COMPLETED'] as const;

function rp(n: number) {
  return 'Rp' + new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(n);
}
function jakartaDateTime(d: Date) {
  return d.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'long', timeStyle: 'short' });
}

export const getNotifications = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const uid = context.userId;
    const [items, withdrawals, refunds, policy, profile] = await Promise.all([
      supabaseAdmin.from('order_items')
        .select('order_id,line_total,orders!inner(order_number,status,paid_at,created_at,completed_at)')
        .eq('seller_id', uid).eq('orders.status', 'PAID'),
      supabaseAdmin.from('withdrawal_requests')
        .select('id,amount,fee,status,account_last4,created_at,completed_at,updated_at')
        .eq('seller_id', uid).order('created_at', { ascending: true }),
      supabaseAdmin.from('refunds')
        .select('id,amount,status,rejection_reason,payout_account_last4,requested_at,processed_at,completed_at')
        .eq('user_id', uid),
      supabaseAdmin.from('seller_payout_policy').select('release_days').eq('id', true).single(),
      supabaseAdmin.from('seller_payout_profiles').select('verification_status').eq('seller_id', uid).maybeSingle(),
    ]);
    for (const r of [items, withdrawals, refunds, policy, profile]) if (r.error) throw new Error(r.error.message);
    const releaseDays = Number(policy.data?.release_days ?? 0);
    const out: FundNotification[] = [];
    const now = Date.now();
    const DAY = 86400000;

    type Agg = { number: string; total: number; at: string; completed: string | null };
    const byOrder = new Map<string, Agg>();
    for (const it of items.data ?? []) {
      const o = it.orders as unknown as { order_number: string; paid_at: string | null; created_at: string; completed_at: string | null };
      const a = byOrder.get(it.order_id) ?? { number: o.order_number, total: 0, at: o.paid_at ?? o.created_at, completed: o.completed_at };
      a.total += Number(it.line_total);
      byOrder.set(it.order_id, a);
    }
    const orderIds = [...byOrder.keys()];
    const refunded = new Set<string>();
    if (orderIds.length) {
      const { data, error } = await supabaseAdmin.from('refunds').select('order_id').in('order_id', orderIds).in('status', [...ACTIVE_REFUND]);
      if (error) throw new Error(error.message);
      for (const r of data ?? []) refunded.add(r.order_id);
    }
    const wds = (withdrawals.data ?? []).filter(w => w.status !== 'rejected' && w.status !== 'failed');
    let pastHold = false;
    for (const [id, a] of byOrder) {
      const base = `Dana ${rp(a.total)} dari pesanan #${a.number}`;
      if (refunded.has(id)) { out.push({ id: `sale-${id}`, at: a.completed ?? a.at, message: 'Dana ditahan karena ada permintaan refund.' }); continue; }
      if (!a.completed) { out.push({ id: `sale-${id}`, at: a.at, message: `${base} sedang ditahan. Akan masuk ke GoPay-mu paling lama 5 hari setelah pembeli menekan 'Pesanan diterima'.` }); continue; }
      const done = new Date(a.completed).getTime();
      const A = done + releaseDays * DAY;
      const due = done + 5 * DAY;
      if (now >= A) pastHold = true;
      const payout = wds.find(w => new Date(w.created_at).getTime() >= A);
      if (payout && (payout.status === 'paid' || payout.status === 'completed')) {
        out.push({ id: `sale-${id}`, at: payout.completed_at ?? payout.updated_at, message: `${base} sudah dikirim ke GoPay ••••${payout.account_last4}.` });
      } else if (now < due) {
        out.push({ id: `sale-${id}`, at: a.completed, message: `${base} sedang diproses. Akan masuk ke GoPay-mu paling lambat ${jakartaDateTime(new Date(due))} WIB.` });
      } else {
        out.push({ id: `sale-${id}`, at: new Date(due).toISOString(), message: `${base} belum masuk lewat 5 hari. Silakan hubungi admin.` });
      }
    }

    for (const w of withdrawals.data ?? []) {
      if (w.status === 'rejected' || w.status === 'failed') out.push({ id: `wd-${w.id}`, at: w.updated_at, message: `Transfer ${rp(Number(w.amount))} dibatalkan. Hubungi admin.` });
    }

    for (const r of refunds.data ?? []) {
      const amt = Number(r.amount);
      let message: string | null = null;
      let at = r.requested_at;
      if (r.status === 'REQUESTED') message = `Permintaan refund ${rp(amt)} sedang ditinjau.`;
      else if (r.status === 'APPROVED') { message = 'Refund disetujui, menunggu transfer ke GoPay.'; at = r.processed_at ?? r.requested_at; }
      else if (r.status === 'REJECTED') { message = `Refund ditolak: ${r.rejection_reason ?? '-'}.`; at = r.processed_at ?? r.requested_at; }
      else if (r.status === 'COMPLETED') { message = `Refund ${rp(amt)} sudah dikirim ke GoPay ••••${r.payout_account_last4 ?? '----'}.`; at = r.completed_at ?? r.requested_at; }
      if (message) out.push({ id: `rf-${r.id}`, at, message });
    }

    out.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    if (pastHold && profile.data?.verification_status !== 'verified') {
      out.unshift({ id: 'gopay-unverified', at: new Date(now).toISOString(), message: 'GoPay-mu belum diverifikasi admin. Hubungi admin agar dana bisa dikirim.' });
    }
    return out;
  });
