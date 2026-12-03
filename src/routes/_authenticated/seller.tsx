import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createSellerProduct, getSellerOverview } from "@/lib/seller.functions";
import { useChatViewer } from "@/hooks/use-chat-viewer";
import { updateDisplayName } from "@/lib/chat.functions";
import { dateTime, rupiah } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/seller")({
  head: () => ({ meta: [
    { title: "Seller earnings — Bezzarre" },
    { name: "description", content: "Manage your listings and review reserved seller earnings and sales history." },
    { property: "og:title", content: "Seller earnings — Bezzarre" },
    { property: "og:description", content: "Your products, sales, reserved balance, and earnings history." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SellerPage,
});

function SellerPage() {
  const qc = useQueryClient();
  const viewer = useChatViewer();
  const updateName = useServerFn(updateDisplayName);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const saveName = useMutation({ mutationFn: () => updateName({ data: { name: displayName ?? viewer.data?.display_name ?? "" } }),
    onSuccess: () => { toast.success("Nama tampilan disimpan."); qc.invalidateQueries({ queryKey: ["chat-viewer"] }); qc.invalidateQueries({ queryKey: ["product-sellers"] }); qc.invalidateQueries({ queryKey: ["product"] }); },
    onError: (error: Error) => toast.error(error.message),
  });
  const overview = useServerFn(getSellerOverview);
  const create = useServerFn(createSellerProduct);
  const { data, isLoading } = useQuery({ queryKey: ["seller-overview"], queryFn: () => overview() });
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("1");
  const [productType, setProductType] = useState<"PHYSICAL" | "DIGITAL">("PHYSICAL");
  const [isRefundable, setIsRefundable] = useState(true);
  const mutation = useMutation({
    mutationFn: () => create({ data: { name, description, price: Number(price), stock: Number(stock), productType, isRefundable } }),
    onSuccess: () => {
      toast.success("Product listed");
      setName(""); setDescription(""); setPrice(""); setStock("1");
      qc.invalidateQueries({ queryKey: ["seller-overview"] });
      qc.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const b = data?.balance;
  const hasPayoutProfile = data?.hasPayoutProfile ?? false;
  return <AppShell>
    <h1 className="mb-2 font-display text-2xl font-bold">Seller earnings</h1>
    <p className="mb-8 text-sm text-muted-foreground">Sales proceeds remain reserved until a release policy is established.</p>
    <form className="mb-8 max-w-sm space-y-2" onSubmit={event => { event.preventDefault(); saveName.mutate(); }}>
      <label htmlFor="display-name" className="block text-sm font-medium">Nama tampilan</label>
      <Input id="display-name" required minLength={2} maxLength={40} value={displayName ?? viewer.data?.display_name ?? ""} onChange={event => setDisplayName(event.target.value)} />
      <p className="text-xs text-muted-foreground">Nama ini terlihat oleh pembeli. Jangan pakai email.</p>
      <Button type="submit" size="sm" disabled={saveName.isPending || viewer.isPending}>Simpan nama</Button>
    </form>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[["Gross sales", b?.gross_sales], ["Net earnings", b?.net_earnings], ["Reserved", b?.reserved_balance], ["Available", b?.available_balance]].map(([label, value]) =>
        <div key={String(label)} className="border-t-2 border-primary bg-card px-4 py-5">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-2 font-display text-2xl font-semibold">{isLoading ? "…" : rupiah(Number(value ?? 0))}</p>
        </div>
      )}
    </div>
    <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section>
        <h2 className="mb-4 text-lg font-semibold">List a product</h2>
        {data && !hasPayoutProfile && <p className="mb-4 text-sm text-muted-foreground">Isi detail GoPay terlebih dahulu sebelum menambahkan produk. <Link to="/payouts" className="text-primary underline">Atur GoPay</Link></p>}
        <form className="space-y-4" onSubmit={(event: FormEvent) => { event.preventDefault(); mutation.mutate(); }}>
          <div><label htmlFor="product-name" className="mb-1 block text-sm">Name</label><Input id="product-name" required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><label htmlFor="product-description" className="mb-1 block text-sm">Description</label><Textarea id="product-description" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label htmlFor="product-price" className="mb-1 block text-sm">Price (IDR)</label><Input id="product-price" type="number" min="1" max="1000000000" step="1" required value={price} onChange={(e) => setPrice(e.target.value)} /></div>
            <div><label htmlFor="product-stock" className="mb-1 block text-sm">Stock</label><Input id="product-stock" type="number" min="0" max="100000" step="1" required value={stock} onChange={(e) => setStock(e.target.value)} /></div>
          </div>
          <div><label className="mb-1 block text-sm" htmlFor="product-type">Type</label><Select value={productType} onValueChange={(value: "PHYSICAL" | "DIGITAL") => setProductType(value)}><SelectTrigger id="product-type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="PHYSICAL">Physical</SelectItem><SelectItem value="DIGITAL">Digital</SelectItem></SelectContent></Select></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isRefundable} onChange={(e) => setIsRefundable(e.target.checked)} className="accent-primary" />Refundable</label>
          <Button type="submit" disabled={mutation.isPending || isLoading || !hasPayoutProfile}>List product</Button>
        </form>
        <h2 className="mb-4 mt-10 text-lg font-semibold">Your products</h2>
        {data?.products.length === 0 && <p className="text-sm text-muted-foreground">You have not listed a product yet.</p>}
        <div className="divide-y divide-border">{data?.products.map((p) => <div key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm"><span className="min-w-0 truncate">{p.name} <span className="text-muted-foreground">· {p.stock} in stock</span></span><span className="shrink-0 font-medium">{rupiah(p.price)}</span></div>)}</div>
      </section>
      <section>
        <h2 className="mb-4 text-lg font-semibold">Earnings history</h2>
        {data?.history.length === 0 && <p className="text-sm text-muted-foreground">No seller earnings yet.</p>}
        <div className="divide-y divide-border">{data?.history.map((entry) => <div key={entry.id} className="flex items-start justify-between gap-3 py-4 text-sm"><div className="min-w-0"><Badge variant="secondary">{entry.type.replaceAll("_", " ")}</Badge><p className="mt-2 break-all font-mono text-xs text-muted-foreground">{entry.reference_id}</p><p className="mt-1 text-xs text-muted-foreground">{dateTime(entry.created_at)}</p></div><div className="shrink-0 text-right"><p className="font-semibold">{entry.direction === "CREDIT" ? "+" : "−"}{rupiah(entry.amount)}</p><p className="mt-1 text-xs text-muted-foreground">{rupiah(entry.balance_after)} net</p></div></div>)}</div>
      </section>
    </div>
  </AppShell>;
}
