import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { Button } from '@/components/ui/button';
import { getWithdrawalQueue, reviewWithdrawal, verifyPayoutAccount, revealPayoutAccount, markWithdrawalPaid, dispatchIrisPayout, runPayoutQueue } from '@/lib/payout.functions';
import { Input } from '@/components/ui/input';
import { rupiah, dateTime } from '@/lib/format';

const SHOW_IRIS_DISPATCH = false;

export const Route = createFileRoute('/_authenticated/payouts/review')({
  head: () => ({ meta: [
    { title: 'Withdrawal review — Bezzarre' },
    { name: 'description', content: 'Administrator review of seller withdrawal requests.' },
    { property: 'og:title', content: 'Withdrawal review — Bezzarre' },
    { property: 'og:description', content: 'Administrator review of seller withdrawal requests.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }), component: ReviewPage,
});
function ReviewPage() {
  const qc = useQueryClient();
  const get = useServerFn(getWithdrawalQueue);
  const review = useServerFn(reviewWithdrawal);
  const verify = useServerFn(verifyPayoutAccount);
  const reveal = useServerFn(revealPayoutAccount);
  const paid = useServerFn(markWithdrawalPaid);
  const dispatch = useServerFn(dispatchIrisPayout);
  const runQueue = useServerFn(runPayoutQueue);
  const queue = useMutation({
    mutationFn: () => runQueue(),
    onSuccess: ({ count }) => { toast.success(`${count} antrean dibuat`); qc.invalidateQueries({ queryKey: ['withdrawal-queue'] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const [reference, setReference] = useState<Record<string,string>>({});
  const [revealed, setRevealed] = useState<Record<string,string>>({});
  const { data, error, isLoading } = useQuery({ queryKey: ['withdrawal-queue'], queryFn: () => get(), retry: false });
  const mutation = useMutation({
    mutationFn: (input: { id: string; action: 'approve' | 'reject' }) => review({ data: input }),
    onSuccess: () => { toast.success('Request updated'); qc.invalidateQueries({ queryKey: ['withdrawal-queue'] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const action = useMutation({
    mutationFn: async (input: { kind: 'verify'|'rejectAccount'|'reveal'|'paid'|'iris'; id: string; sellerId: string }) => {
      if (input.kind === 'verify' || input.kind === 'rejectAccount') return verify({ data: { sellerId: input.sellerId, status: input.kind === 'verify' ? 'verified' : 'rejected' } });
      if (input.kind === 'reveal') { const result = await reveal({ data: { id: input.id } }); setRevealed(prev => ({ ...prev, [input.id]: result.number })); return result; }
      if (input.kind === 'paid') return paid({ data: { id: input.id, reference: reference[input.id] ?? '' } });
      return dispatch({ data: { id: input.id } });
    },
    onSuccess: () => { toast.success('Updated'); qc.invalidateQueries({ queryKey: ['withdrawal-queue'] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  return <AppShell><h1 className="mb-2 font-display text-2xl font-bold">Withdrawal review <span className="ml-2 text-sm font-medium text-primary">Sandbox mode</span></h1><p className="mb-7 text-sm text-muted-foreground">Approve requests before dispatch. Manual settlement requires a real transfer reference.</p>
    {data && !error && <Button className="mb-7" disabled={queue.isPending} onClick={() => queue.mutate()}>Buat antrean transfer sekarang</Button>}
    {error ? <p role="alert" className="text-destructive">Administrator access required.</p> : isLoading ? <p>Loading…</p> : <><h2 className="font-semibold">Payout accounts</h2><div className="divide-y divide-border">{data?.profiles.map(p => <div key={p.seller_id} className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm"><div><p className="font-medium">{p.account_holder_name} · {p.bank_code.toUpperCase()} •••• {p.account_last4}</p><p className="text-muted-foreground">{p.verification_status} · {p.seller_id}</p></div><div className="flex gap-2"><Button size="sm" disabled={action.isPending} onClick={() => action.mutate({ kind:'verify', id:'', sellerId:p.seller_id })}>Verify</Button><Button size="sm" variant="outline" disabled={action.isPending} onClick={() => action.mutate({ kind:'rejectAccount', id:'', sellerId:p.seller_id })}>Reject</Button></div></div>)}</div><h2 className="mt-9 font-semibold">Requests</h2>{data?.requests.length === 0 ? <p className="mt-4 text-muted-foreground">No requests.</p> : <div className="divide-y divide-border">{data?.requests.map(w => <div key={w.id} className="space-y-3 py-5"><div><p className="font-semibold">{rupiah(w.amount)} · {w.status} · net {rupiah(w.amount-w.fee)}</p><p className="text-sm text-muted-foreground">{w.bank_code.toUpperCase()} •••• {w.account_last4} · {dateTime(w.created_at)}</p><p className="text-sm text-muted-foreground">Dibuat pada {dateTime(w.created_at)}</p>{w.status !== 'paid' && w.status !== 'completed' && Date.now() > new Date(w.created_at).getTime() + (5 - (data?.releaseDays ?? 0)) * 86400000 && <span className="inline-block rounded bg-destructive px-2 py-0.5 text-xs font-medium text-destructive-foreground">Lewat batas</span>}<p className="font-mono text-xs text-muted-foreground">{w.id}</p></div>{w.status === 'pending' && <div className="flex gap-2"><Button size="sm" disabled={mutation.isPending} onClick={() => mutation.mutate({ id: w.id, action: 'approve' })}>Approve</Button><Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate({ id: w.id, action: 'reject' })}>Reject</Button></div>}{w.status === 'approved' && <div className="space-y-3"><Button size="sm" variant="outline" disabled={action.isPending} onClick={() => action.mutate({ kind:'reveal', id:w.id, sellerId:w.seller_id })}>Reveal account number</Button>{revealed[w.id] && <p className="font-mono text-sm">{revealed[w.id]}</p>}<div className="flex flex-wrap gap-2"><Input aria-label={`Transfer reference for ${w.id}`} placeholder="Transfer reference" className="max-w-xs" value={reference[w.id] ?? ''} onChange={e => setReference(prev => ({ ...prev, [w.id]:e.target.value }))} /><Button size="sm" disabled={action.isPending || (reference[w.id]?.trim().length ?? 0)<3} onClick={() => action.mutate({ kind:'paid', id:w.id, sellerId:w.seller_id })}>Mark as paid</Button>{SHOW_IRIS_DISPATCH && data.irisConfigured && <Button size="sm" variant="outline" disabled={action.isPending} onClick={() => action.mutate({ kind:'iris', id:w.id, sellerId:w.seller_id })}>Send via Iris Sandbox</Button>}</div></div>}</div>)}</div>}</>}
  </AppShell>;
}
