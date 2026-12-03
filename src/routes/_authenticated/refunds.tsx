import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { listMyRefunds, getOperatorQueue, decideRefund, revealRefundAccount } from "@/lib/marketplace.functions";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { rupiah, dateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/refunds")({
  head: () => ({
    meta: [
      { title: "Refunds — Bezzarre" },
      { name: "description", content: "Track your refund requests and process them as an operator." },
      { property: "og:title", content: "Refunds — Bezzarre" },
      { property: "og:description", content: "Refund requests and the operator review queue." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RefundsPage,
});

type Action = "APPROVE" | "REJECT" | "PROCESS" | "COMPLETE";

function RefundsPage() {
  const qc = useQueryClient();
  const mine = useServerFn(listMyRefunds);
  const queue = useServerFn(getOperatorQueue);
  const decide = useServerFn(decideRefund);
  const reveal = useServerFn(revealRefundAccount);
  const revealMutation = useMutation({
    mutationFn: (id: string) => reveal({ data: { id } }),
    onSuccess: (res) => toast.info(`Nomor GoPay: ${res.number}`, { duration: 15000 }),
    onError: (e: Error) => toast.error(e.message),
  });

  const { data: myRefunds } = useQuery({ queryKey: ["my-refunds"], queryFn: () => mine() });
  const { data: queueRows, error: queueError } = useQuery({
    queryKey: ["refund-queue"],
    queryFn: () => queue(),
    retry: false,
  });

  const decideMutation = useMutation({
    mutationFn: (v: { refundId: string; action: Action }) => decide({ data: v }),
    onSuccess: () => {
      toast.success("Refund updated");
      qc.invalidateQueries({ queryKey: ["refund-queue"] });
      qc.invalidateQueries({ queryKey: ["my-refunds"] });
      qc.invalidateQueries({ queryKey: ["account"] });
      qc.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const nextActions: Record<string, Action[]> = {
    REQUESTED: ["APPROVE", "REJECT"],
    APPROVED: ["PROCESS", "COMPLETE"],
    PROCESSING: ["COMPLETE"],
  };

  return (
    <AppShell>
      <h1 className="mb-6 font-display text-2xl font-bold">Refunds</h1>
      <Tabs defaultValue="mine">
        <TabsList>
          <TabsTrigger value="mine">My requests</TabsTrigger>
          <TabsTrigger value="queue">Operator console</TabsTrigger>
        </TabsList>

        <TabsContent value="mine" className="mt-5 space-y-3">
          {(myRefunds ?? []).length === 0 && (
            <p className="text-muted-foreground">You have no refund requests.</p>
          )}
          {myRefunds?.map((r) => (
            <Card key={r.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p className="font-medium">
                    {(r.order as { order_number: string } | null)?.order_number}
                  </p>
                  <p className="font-mono text-xs text-muted-foreground">{r.refund_reference}</p>
                  <p className="text-sm text-muted-foreground">
                    {rupiah(r.amount)} · requested {dateTime(r.requested_at)}
                  </p>
                </div>
                <Badge variant={r.status === "COMPLETED" ? "default" : "secondary"}>{r.status}</Badge>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="queue" className="mt-5 space-y-3">
          {queueError ? (
            <Card>
              <CardContent className="py-5 text-sm text-muted-foreground">
                You don't have operator access. An administrator must assign it to your account.
              </CardContent>
            </Card>
          ) : (queueRows ?? []).length === 0 ? (
            <p className="text-muted-foreground">No refund requests in the queue.</p>
          ) : (
            queueRows?.map((r) => (
              <Card key={r.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">
                    {(r.order as { order_number: string } | null)?.order_number} · {rupiah(r.amount)}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm text-muted-foreground">
                    <p className="font-mono text-xs">{r.refund_reference}</p>
                    <p>{r.reason || "No reason given"}</p>
                    <p>Requested {dateTime(r.requested_at)}</p>
                    <p>
                      GoPay: {r.payout_holder_name ?? "-"} ·{" "}
                      {r.payout_account_last4 ? `•••• ${r.payout_account_last4}` : "-"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{r.status}</Badge>
                    {r.payout_account_last4 && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={revealMutation.isPending}
                        onClick={() => revealMutation.mutate(r.id)}
                      >
                        Lihat nomor GoPay
                      </Button>
                    )}
                    {(nextActions[r.status] ?? []).map((action) => (
                      <Button
                        key={action}
                        size="sm"
                        variant={action === "REJECT" ? "outline" : "default"}
                        disabled={decideMutation.isPending}
                        onClick={() => decideMutation.mutate({ refundId: r.id, action })}
                      >
                        {action === "COMPLETE"
                          ? "Tandai sudah dikirim ke GoPay"
                          : action.charAt(0) + action.slice(1).toLowerCase()}
                      </Button>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}
