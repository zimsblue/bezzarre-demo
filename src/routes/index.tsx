import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { listProducts, addToCart } from "@/lib/marketplace.functions";
import { AppShell } from "@/components/AppShell";
import { BannerSlider } from "@/components/BannerSlider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { rupiah } from "@/lib/format";
import { getPublicProfiles } from "@/lib/chat.functions";
import { ChatAvatar } from "@/components/ChatAvatar";
import { firstLetter } from "@/lib/chat-ui";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Bezzarre — belanja dan bayar melalui Midtrans" },
      {
        name: "description",
        content:
          "Beli barang fisik dan digital, bayar melalui Midtrans, dan pantau pesanan serta refund ke GoPay.",
      },
      { property: "og:title", content: "Bezzarre — belanja dan bayar melalui Midtrans" },
      {
        property: "og:description",
        content: "Belanja, pembayaran melalui Midtrans, dan refund ke GoPay.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Storefront,
});

function Storefront() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const add = useServerFn(addToCart);
  const { data: products, isLoading } = useQuery({
    queryKey: ["products"],
    queryFn: () => listProducts(),
  });

  const sellerIds = [...new Set((products ?? []).flatMap(product => product.seller_id ? [product.seller_id] : []))];
  const profiles = useServerFn(getPublicProfiles);
  const { data: sellers } = useQuery({ queryKey: ["product-sellers", sellerIds], enabled: sellerIds.length > 0,
    queryFn: () => profiles({ data: { ids: sellerIds } }),
  });

  const addMutation = useMutation({
    mutationFn: async (productId: string) => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        navigate({ to: "/auth" });
        throw new Error("Please sign in first");
      }
      return add({ data: { productId, quantity: 1 } });
    },
    onSuccess: () => {
      toast.success("Added to cart");
      qc.invalidateQueries({ queryKey: ["cart"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <AppShell wide>
      <BannerSlider />
      <section className="mb-10 rounded-3xl border border-border bg-card px-7 py-10">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Sandbox marketplace
        </p>
        <h1 className="mt-3 max-w-2xl font-display text-4xl font-bold leading-tight text-foreground">
          Belanja dan bayar melalui Midtrans.
        </h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          Bayar pesanan melalui Midtrans. Refund yang disetujui dikirim admin ke GoPay pembeli.
        </p>
      </section>

      <h2 className="mb-4 font-display text-xl font-semibold">Products</h2>
      {isLoading ? (
        <p className="text-muted-foreground">Loading products…</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6">
          {products?.map((p) => (
            <Card key={p.id} className="group relative flex flex-col overflow-hidden transition-colors duration-150 hover:border-primary">
              <Link to="/products/$productId" params={{ productId: p.id }} aria-label={`Lihat ${p.name}`} className="absolute inset-0 rounded-lg focus-visible:outline-2 focus-visible:outline-ring" />
              <div aria-hidden="true" className="flex aspect-[4/3] items-center justify-center bg-secondary font-display text-[56px] font-bold text-primary">{firstLetter(p.name)}</div>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <CardTitle className="min-w-0 break-words text-base leading-snug transition-colors duration-150 group-hover:text-primary">{p.name}</CardTitle>
                  <Badge variant="outline" className="shrink-0">
                    {p.product_type === "DIGITAL" ? "Digital" : "Physical"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex-1 space-y-3">
                <p className="break-words text-sm text-muted-foreground">{p.description}</p>
                {!p.is_refundable && (
                  <p className="text-xs font-medium text-destructive">Non-refundable item</p>
                )}
              </CardContent>
              <CardFooter className="flex items-center justify-between">
                <span className="font-display text-lg font-bold">{rupiah(p.price)}</span>
                <Button size="sm" className="relative z-10" onClick={() => addMutation.mutate(p.id)} disabled={addMutation.isPending}>
                  Add to cart
                </Button>
              </CardFooter>
              <div className="flex items-center gap-2 px-6 pb-5 text-sm">
                <ChatAvatar small name={sellers?.find(seller => seller.id === p.seller_id)?.display_name || "Penjual"} />
                <span className="min-w-0 truncate text-muted-foreground">{sellers?.find(seller => seller.id === p.seller_id)?.display_name || "Penjual"}</span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}