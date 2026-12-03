import { createFileRoute, Link, Outlet, useRouterState } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getPayoutOverview, savePayoutProfile } from '@/lib/payout.functions';
import { normalizeGoPayNumber } from '@/lib/gopay';
import { dateTime, rupiah } from '@/lib/format';

export const Route = createFileRoute('/_authenticated/payouts')({
  head: () => ({ meta: [
    { title: 'Payout settings — Bezzarre' },
    { name: 'description', content: 'Manage your seller payout account and review withdrawal requests.' },
    { property: 'og:title', content: 'Payout settings — Bezzarre' },
    { property: 'og:description', content: 'Seller bank details and withdrawal requests.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }), component: PayoutsRoute,
});

function PayoutsRoute() {
  const reviewing = useRouterState({ select: state => state.matches.some(match => match.routeId === '/_authenticated/payouts/review') });
  return reviewing ? <Outlet /> : <PayoutsPage />;
}

function PayoutsPage() {
  const qc = useQueryClient();
  const get = useServerFn(getPayoutOverview);
  const save = useServerFn(savePayoutProfile);
  const { data, isLoading, error } = useQuery({ queryKey: ['payout-overview'], queryFn: () => get() });
  const [holder, setHolder] = useState('');
  const [number, setNumber] = useState('');
  const [confirmNumber, setConfirmNumber] = useState('');
  const [editing, setEditing] = useState(false);
  const saveMutation = useMutation({
    mutationFn: () => save({ data: { holder, accountNumber: number } }),
    onSuccess: () => { toast.success('Payout details saved'); setNumber(''); setConfirmNumber(''); setEditing(false); qc.invalidateQueries({ queryKey: ['payout-overview'] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const profile = data?.profile;
  const openTotal = (data?.withdrawals ?? []).filter(w => ['pending','approved','processing'].includes(w.status)).reduce((s, w) => s + Number(w.amount), 0);
  const sentTotal = (data?.withdrawals ?? []).filter(w => w.status === 'paid' || w.status === 'completed').reduce((s, w) => s + Number(w.amount) - Number(w.fee), 0);
  const verificationLabel = profile?.verification_status === 'verified' ? 'Terverifikasi' : profile?.verification_status === 'rejected' ? 'Ditolak' : 'Belum diverifikasi';
  return <AppShell>
    <div className="mb-8 flex flex-wrap items-center justify-between gap-3"><div><h1 className="font-display text-2xl font-bold">Payout settings</h1><p className="mt-1 text-sm text-muted-foreground">Pendapatan penjual dicairkan ke GoPay.</p></div><Link to="/payouts/review" className="text-sm text-primary underline">Admin review</Link></div>
    {error && <p role="alert" className="mb-5 text-destructive">Unable to load payout details: {error.message}</p>}
    <div className="grid gap-10 lg:grid-cols-2">
      <section>
        <h2 className="mb-4 text-lg font-semibold">Detail GoPay</h2>
        {isLoading ? <p className="text-muted-foreground">Loading…</p> : profile && !editing ? <div className="space-y-3 border-t border-border py-4"><p className="font-medium">{profile.bank_code === 'GOPAY' ? 'GoPay' : profile.bank_code.toUpperCase()}</p><p>{profile.account_holder_name}</p><p className="font-mono">••••{profile.account_last4}</p><p className="text-sm text-muted-foreground">Status verifikasi: {verificationLabel}</p><Button variant="outline" onClick={() => { setHolder(profile.account_holder_name); setNumber(''); setConfirmNumber(''); setEditing(true); }}>Ubah nomor GoPay</Button></div> : <form className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); if (normalizeGoPayNumber(number) !== normalizeGoPayNumber(confirmNumber)) { toast.error('Nomor GoPay tidak sama.'); return; } saveMutation.mutate(); }}>
          <div><p className="mb-1 text-sm">Metode pencairan</p><p className="font-medium">GoPay</p></div>
          <div><label className="mb-1 block text-sm" htmlFor="payout-holder">Nama di GoPay</label><Input id="payout-holder" autoComplete="name" required minLength={2} maxLength={120} value={holder} onChange={e => setHolder(e.target.value)} /></div>
          <div><label className="mb-1 block text-sm" htmlFor="payout-number">Nomor GoPay</label><Input id="payout-number" autoComplete="tel" inputMode="tel" type="tel" required value={number} onChange={e => setNumber(e.target.value)} /></div>
          <div><label className="mb-1 block text-sm" htmlFor="payout-number-confirm">Ketik ulang nomor GoPay</label><Input id="payout-number-confirm" autoComplete="off" inputMode="tel" type="tel" required value={confirmNumber} onChange={e => setConfirmNumber(e.target.value)} /></div>
          <div className="flex gap-2"><Button type="submit" disabled={saveMutation.isPending}>Simpan GoPay</Button>{editing && <Button type="button" variant="outline" onClick={() => { setEditing(false); setNumber(''); setConfirmNumber(''); }}>Cancel</Button>}</div>
        </form>}
        <h2 className="mb-3 mt-10 text-lg font-semibold">Account changes</h2>
        {data?.audit.length === 0 && <p className="text-sm text-muted-foreground">No changes yet.</p>}
        <div className="divide-y divide-border">{data?.audit.map(a => <p key={a.id} className="py-3 text-sm">{a.action === 'created' ? 'Added' : 'Changed'} · {(a.new_bank_code ?? 'bank').toUpperCase()} •••• {a.new_last4 ?? '—'} <span className="text-muted-foreground">· {dateTime(a.created_at)}</span></p>)}</div>
      </section>
      <section>
        <h2 className="mb-3 text-lg font-semibold">Withdrawals</h2>
         <div className="grid grid-cols-3 gap-4 border-t border-border py-4"><div><p className="text-sm text-muted-foreground">Ditahan</p><p className="mt-1 text-xl font-semibold">{rupiah(data?.balance?.held_balance)}</p></div><div><p className="text-sm text-muted-foreground">Menunggu transfer admin</p><p className="mt-1 text-xl font-semibold">{rupiah(openTotal)}</p></div><div><p className="text-sm text-muted-foreground">Sudah dikirim</p><p className="mt-1 text-xl font-semibold">{rupiah(sentTotal)}</p></div></div>
         <p className="mb-4 text-sm text-muted-foreground">Dana penjualan dikirim otomatis ke GoPay-mu paling lama 5 hari setelah pembeli menekan 'Pesanan diterima'. Kalau lebih dari itu belum masuk, hubungi admin.</p>
        <h3 className="mb-2 mt-9 font-semibold">Riwayat transfer</h3>
        {data?.withdrawals.length === 0 && <p className="text-sm text-muted-foreground">No withdrawal requests.</p>}
        <div className="divide-y divide-border">{data?.withdrawals.map(w => <div key={w.id} className="flex justify-between gap-3 py-3 text-sm"><div><p className="font-medium">{rupiah(w.amount)} · {w.status}</p><p className="text-muted-foreground">{w.bank_code.toUpperCase()} •••• {w.account_last4} · {dateTime(w.created_at)}</p>{w.failure_reason && <p className="text-destructive">{w.failure_reason}</p>}</div><span className="text-muted-foreground">Fee {rupiah(w.fee)}</span></div>)}</div>
      </section>
    </div>
  </AppShell>;
}
