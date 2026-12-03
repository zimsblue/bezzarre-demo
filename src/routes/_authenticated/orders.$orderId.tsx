import { createFileRoute, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  getOrder,
  createMidtransOrderPayment,
  verifyPayment,
  requestRefund,
} from "@/lib/marketplace.functions";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useState } from "react";
import { rupiah, dateTime } from "@/lib/format";
import { confirmOrderCompletion, openOrderDispute } from '@/lib/payout.functions';

export const Route = createFileRoute("/_authenticated/orders/$orderId")({
  head: () => ({
    meta: [
      { title: "Order detail — Bezzarre" },
      { name: "description", content: "Pay, verify payment and request a refund for this order." },
      { property: "og:title", content: "Order detail — Bezzarre" },
      { property: "og:description", content: "Pay, verify and refund this order." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OrderDetail,
});

function OrderDetail() {
  const { orderId } = useParams({ from: "/_authenticated/orders/$orderId" });
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const [gopayHolder, setGopayHolder] = useState("");
  const [gopayNumber, setGopayNumber] = useState("");
  const [gopayConfirm, setGopayConfirm] = useState("");
  const [disputeReason, setDisputeReason] = useState('');
  const confirmCompletion = useServerFn(confirmOrderCompletion);
  const openDispute = useServerFn(openOrderDispute);

  const fetchOrder = useServerFn(getOrder);
  const payMidtrans = useServerFn(createMidtransOrderPayment);
  const verify = useServerFn(verifyPayment);
  const refund = useServerFn(requestRefund);

  const { data, isLoading } = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => fetchOrder({ data: { orderId } }),
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["order", orderId] });
    qc.invalidateQueries({ queryKey: ["orders"] });
    qc.invalidateQueries({ queryKey: ["account"] });
  };

  const midtransMutation = useMutation({
    mutationFn: () => payMidtrans({ data: { orderId } }),
    onSuccess: (res) => {
      window.location.href = res.redirectUrl;
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const verifyMutation = useMutation({
    mutationFn: (reference: string) => verify({ data: { reference } }),
    onSuccess: (res) => {
      toast[res.ok ? "success" : "error"](res.message);
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const refundMutation = useMutation({
    mutationFn: () => refund({ data: { orderId, reason: reason || undefined, gopayHolder, gopayNumber } }),
    onSuccess: () => {
      toast.success("Refund requested");
      setReason("");
      refresh();
      qc.invalidateQueries({ queryKey: ["refund-queue"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const completionMutation = useMutation({ mutationFn: () => confirmCompletion({ data: { orderId } }), onSuccess: () => { toast.success('Order completion confirmed'); refresh(); }, onError: (e: Error) => toast.error(e.message) });
  const disputeMutation = useMutation({ mutationFn: () => openDispute({ data: { orderId, reason: disputeReason } }), onSuccess: () => { toast.success('Dispute opened'); setDisputeReason(''); refresh(); }, onError: (e: Error) => toast.error(e.message) });

  if (isLoading || !data) {
    return (
      <AppShell>
        <p className="text-muted-foreground">Loading order…</p>
      </AppShell>
    );
  }

  const { order, payments, refunds } = data;
  const refundableTotal = order.order_items
    .filter((i) => i.is_refundable)
    .reduce((s, i) => s + Number(i.line_total), 0);
  const hasActiveRefund = refunds.some((r) =>
    ["REQUESTED", "APPROVED", "PROCESSING", "COMPLETED"].includes(r.status),
  );
  const hasOpenRefund = refunds.some((r) =>
    ["REQUESTED", "APPROVED", "PROCESSING"].includes(r.status),
  );

  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">{order.order_number}</h1>
          <p className="text-sm text-muted-foreground">Created {dateTime(order.created_at)}</p>
        </div>
        <Badge>{order.status}</Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Items</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {order.order_items.map((i) => (
                <div key={i.id} className="flex items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-medium">{i.product_name}</p>
                    <p className="text-muted-foreground">
                      {i.product_type} · {i.quantity} × {rupiah(i.unit_price)}
                      {!i.is_refundable && " · non-refundable"}
                    </p>
                  </div>
                  <span className="font-medium">{rupiah(i.line_total)}</span>
                </div>
              ))}
              <div className="flex justify-between gap-4 border-t border-border pt-3 text-sm">
                <span>Items subtotal</span>
                <span>{rupiah(order.order_items.reduce((sum, item) => sum + Number(item.line_total), 0))}</span>
              </div>
              <div className="flex justify-between gap-4 text-sm">
                <span>Service fee</span>
                <span>{rupiah(order.service_fee)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-3 font-display text-lg font-semibold">
                <span>Total</span>
                <span>{rupiah(order.total_amount)}</span>
              </div>
              {Number(order.service_fee) > 0 && <p className="text-xs text-muted-foreground">The service fee is non-refundable.</p>}
              {order.note && <div className="border-t border-border pt-3 text-sm"><p className="font-medium">Order note</p><p className="whitespace-pre-wrap break-words text-muted-foreground">{order.note}</p></div>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Payments</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {payments.length === 0 && (
                <p className="text-sm text-muted-foreground">No payment attempts yet.</p>
              )}
              {payments.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-mono text-xs">{p.payment_reference}</p>
                    <p className="text-muted-foreground">
                      {p.provider === "WALLET" ? "Pembayaran lama" : p.provider} · {rupiah(p.amount)} · {dateTime(p.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={p.status === "PAID" ? "default" : "secondary"}>{p.status}</Badge>
                    {p.provider === "MIDTRANS" && p.status !== "PAID" && (
                      <>
                        {p.redirect_url && (
                          <a href={p.redirect_url} target="_blank" rel="noreferrer">
                            <Button size="sm" variant="outline">
                              Open payment page
                            </Button>
                          </a>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => verifyMutation.mutate(p.payment_reference)}
                          disabled={verifyMutation.isPending}
                        >
                          Verify status
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {refunds.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Refunds</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {refunds.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs">{r.refund_reference}</p>
                      <p className="text-muted-foreground">
                        {rupiah(r.amount)} · requested {dateTime(r.requested_at)}
                      </p>
                    </div>
                    <Badge variant="secondary">{r.status}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {order.status === "PAID" && (
            <section className="space-y-3 border-t border-border pt-5">
              <h2 className="font-semibold">Penyelesaian pesanan</h2>
              {order.completed_at ? (
                <p className="text-sm text-muted-foreground">
                  Pesanan sudah diterima pada {new Date(order.completed_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" })} WIB.
                </p>
              ) : (
                <>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="outline" disabled={completionMutation.isPending || hasOpenRefund}>
                        Pesanan diterima
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Yakin pesanan sudah diterima?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Setelah ini refund dan komplain tidak bisa diajukan lagi.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction onClick={() => completionMutation.mutate()} disabled={completionMutation.isPending}>
                          Ya, pesanan diterima
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                  {hasOpenRefund && <p className="text-sm text-muted-foreground">Selesaikan dulu permintaan refund.</p>}
                  <p className="text-sm text-muted-foreground">
                    Setelah kamu menekan tombol ini, refund dan komplain tidak bisa diajukan lagi, dan dana akan diteruskan ke penjual. Pastikan barang sudah diterima dan sesuai.
                  </p>
                  <label className="block text-sm" htmlFor="dispute-reason">Laporkan masalah pesanan</label>
                  <Textarea
                    id="dispute-reason"
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    placeholder="Jelaskan masalah pada pesanan ini"
                  />
                  <Button variant="outline" disabled={disputeMutation.isPending || disputeReason.trim().length < 10} onClick={() => disputeMutation.mutate()}>
                    Kirim komplain
                  </Button>
                </>
              )}
            </section>
          )}
          {order.status === "PENDING" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Pembayaran pesanan</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => midtransMutation.mutate()}
                  disabled={midtransMutation.isPending}
                >
                  Bayar melalui Midtrans
                </Button>
                <p className="text-xs text-muted-foreground">
                  Midtrans opens the hosted sandbox checkout. Once paid, the notification updates
                  this order automatically — or press “Verify status”.
                </p>
              </CardContent>
            </Card>
          )}

          {order.status === "PAID" && !order.completed_at && !hasActiveRefund && refundableTotal > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Request a refund</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Refundable amount: <strong>{rupiah(refundableTotal)}</strong>.
                </p>
                <p className="text-sm">Uang refund akan dikirim admin ke GoPay ini. Pastikan nomornya benar.</p>
                <label className="block text-sm" htmlFor="refund-gopay-holder">Nama di GoPay</label>
                <Input id="refund-gopay-holder" value={gopayHolder} onChange={(e) => setGopayHolder(e.target.value)} />
                <label className="block text-sm" htmlFor="refund-gopay-number">Nomor GoPay</label>
                <Input id="refund-gopay-number" inputMode="tel" value={gopayNumber} onChange={(e) => setGopayNumber(e.target.value)} />
                <label className="block text-sm" htmlFor="refund-gopay-confirm">Ketik ulang nomor GoPay</label>
                <Input id="refund-gopay-confirm" inputMode="tel" value={gopayConfirm} onChange={(e) => setGopayConfirm(e.target.value)} />
                {gopayConfirm && gopayConfirm !== gopayNumber && (
                  <p className="text-sm text-destructive">Nomor GoPay tidak sama.</p>
                )}
                <Textarea
                  placeholder="Why are you requesting a refund?"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                <Button
                  className="w-full"
                  onClick={() => refundMutation.mutate()}
                  disabled={refundMutation.isPending || gopayHolder.trim().length < 2 || !gopayNumber || gopayNumber !== gopayConfirm}
                >
                  Submit refund request
                </Button>
              </CardContent>
            </Card>
          )}

          {order.status === "PAID" && !order.completed_at && refundableTotal === 0 && (
            <Card>
              <CardContent className="py-5 text-sm text-muted-foreground">
                This order only contains non-refundable items, so refunds are blocked.
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  );
}
