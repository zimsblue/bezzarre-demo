import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getCart, setCartQuantity, createOrder } from "@/lib/marketplace.functions";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useState } from "react";
import { rupiah } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/cart")({
  head: () => ({
    meta: [
      { title: "Your cart — Bezzarre" },
      { name: "description", content: "Periksa keranjang dan bayar melalui Midtrans." },
      { property: "og:title", content: "Your cart — Bezzarre" },
      { property: "og:description", content: "Review your cart and check out." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CartPage,
});

function CartPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const fetchCart = useServerFn(getCart);
  const setQty = useServerFn(setCartQuantity);
  const checkout = useServerFn(createOrder);
  const [note, setNote] = useState("");

  const { data: cart, isLoading, isFetching, error } = useQuery({ queryKey: ["cart"], queryFn: () => fetchCart() });
  const items = cart?.items ?? [];

  const qtyMutation = useMutation({
    mutationFn: (v: { itemId: string; quantity: number }) => setQty({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cart"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const checkoutMutation = useMutation({
    mutationFn: () => checkout({ data: { note: note || undefined } }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["cart"] });
      toast.success(`Order ${res.orderNumber} created`);
      navigate({ to: "/orders/$orderId", params: { orderId: res.orderId } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <AppShell>
      <h1 className="mb-6 font-display text-2xl font-bold">Your cart</h1>
      {isLoading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="text-destructive">{error.message}</p>
      ) : items.length === 0 ? (
        <p className="text-muted-foreground">Your cart is empty.</p>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const p = item.product as unknown as {
              name: string;
              price: number;
              product_type: string;
              is_refundable: boolean;
            };
            return (
              <Card key={item.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div>
                    <p className="font-medium">{p.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {rupiah(p.price)} · {p.product_type}
                      {!p.is_refundable && " · non-refundable"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        qtyMutation.mutate({ itemId: item.id, quantity: item.quantity - 1 })
                      }
                    >
                      −
                    </Button>
                    <span className="w-8 text-center">{item.quantity}</span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        qtyMutation.mutate({ itemId: item.id, quantity: item.quantity + 1 })
                      }
                    >
                      +
                    </Button>
                    <span className="ml-4 w-32 text-right font-medium">
                      {rupiah(Number(p.price) * item.quantity)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
          <div className="space-y-4 border-t border-border py-5">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between gap-4"><span>Items subtotal</span><span>{rupiah(cart?.itemsSubtotal ?? 0)}</span></div>
              <div className="flex justify-between gap-4"><span>Service fee</span><span>{rupiah(cart?.serviceFee ?? 0)}</span></div>
              <div className="flex justify-between gap-4 font-display text-lg font-semibold"><span>Total</span><span>{rupiah(cart?.total ?? 0)}</span></div>
            </div>
            <p className="text-xs text-muted-foreground">The service fee is non-refundable.</p>
            <div className="space-y-2">
              <label htmlFor="order-note" className="text-sm font-medium">Order note (optional)</label>
              <Textarea id="order-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} />
              <p className="text-right text-xs text-muted-foreground">{note.length}/500</p>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => checkoutMutation.mutate()} disabled={checkoutMutation.isPending || qtyMutation.isPending || isFetching}>
                Checkout
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
