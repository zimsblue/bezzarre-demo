import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listOrders } from "@/lib/marketplace.functions";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { rupiah, dateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/orders/")({
  head: () => ({
    meta: [
      { title: "Your orders — Bezzarre" },
      { name: "description", content: "Every order you placed, with payment and refund status." },
      { property: "og:title", content: "Your orders — Bezzarre" },
      { property: "og:description", content: "Order history with payment and refund status." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OrdersPage,
});

const statusTone: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  PAID: "default",
  PENDING: "secondary",
  REFUNDED: "outline",
  CANCELLED: "destructive",
  FAILED: "destructive",
};

function OrdersPage() {
  const fetchOrders = useServerFn(listOrders);
  const { data, isLoading } = useQuery({ queryKey: ["orders"], queryFn: () => fetchOrders() });

  return (
    <AppShell>
      <h1 className="mb-6 font-display text-2xl font-bold">Your orders</h1>
      {isLoading ? (
        <p className="text-muted-foreground">Loading…</p>
      ) : !data || data.length === 0 ? (
        <p className="text-muted-foreground">No orders yet.</p>
      ) : (
        <div className="space-y-3">
          {data.map((o) => (
            <Link key={o.id} to="/orders/$orderId" params={{ orderId: o.id }}>
              <Card className="transition-colors hover:border-primary/50">
                <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div>
                    <p className="font-medium">{o.order_number}</p>
                    <p className="text-sm text-muted-foreground">
                      {dateTime(o.created_at)} · {o.order_items.length} item(s)
                      {o.payment_method ? ` · ${o.payment_method}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <Badge variant={statusTone[o.status] ?? "secondary"}>{o.status}</Badge>
                    <span className="font-display font-semibold">{rupiah(o.total_amount)}</span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </AppShell>
  );
}
