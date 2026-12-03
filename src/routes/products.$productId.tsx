import { createFileRoute, Link, notFound, useNavigate } from '@tanstack/react-router';
import { queryOptions, useSuspenseQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { getProduct } from '@/lib/products.functions';
import { addToCart } from '@/lib/marketplace.functions';
import { startConversation } from '@/lib/chat.functions';
import { CHAT_RETURN_KEY, firstLetter } from '@/lib/chat-ui';
import { useChatViewer } from '@/hooks/use-chat-viewer';
import { AppShell } from '@/components/AppShell';
import { ChatAvatar } from '@/components/ChatAvatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { rupiah } from '@/lib/format';
const productOptions = (productId: string) => queryOptions({ queryKey: ['product', productId], queryFn: () => getProduct({ data: { productId } }) });
export const Route = createFileRoute('/products/$productId')({
  loader: async ({ context, params }) => {
    const product = await context.queryClient.ensureQueryData(productOptions(params.productId));
    if (!product) throw notFound();
    return { name: product.name, description: product.description };
  },
  head: ({ loaderData }) => {
    const title = loaderData ? `${loaderData.name} — Bezzarre` : 'Produk tidak ditemukan — Bezzarre';
    const description = loaderData?.description || 'Detail produk dan penjual di Bezzarre.';
    return { meta: [{ title }, { name: 'description', content: description }, { property: 'og:title', content: title }, { property: 'og:description', content: description }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] };
  },
  component: ProductPage,
  errorComponent: () => <AppShell><p role="alert">Produk tidak bisa dimuat.</p><Link to="/">← Kembali ke Store</Link></AppShell>,
  notFoundComponent: () => <AppShell><p>Produk tidak ditemukan.</p><Link to="/">← Kembali ke Store</Link></AppShell>,
});
function ProductPage() {
  const { productId } = Route.useParams();
  const { data: product } = useSuspenseQuery(productOptions(productId));
  const viewer = useChatViewer();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const start = useServerFn(startConversation);
  const add = useServerFn(addToCart);
  const chat = useMutation({ mutationFn: () => start({ data: { productId } }), onSuccess: result => { navigate({ to: '/chat', search: { c: result.id } }); }, onError: (error: Error) => toast.error(error.message) });
  const cart = useMutation({ mutationFn: () => add({ data: { productId, quantity: 1 } }), onSuccess: () => { toast.success('Ditambahkan ke keranjang.'); qc.invalidateQueries({ queryKey: ['cart'] }); }, onError: (error: Error) => toast.error(error.message) });
  if (!product) return null;
  const sellerName = product.seller?.display_name || 'Penjual';
  const mine = viewer.data?.id === product.seller_id;
  function requireLogin(action: () => void) {
    if (!viewer.data) { sessionStorage.setItem(CHAT_RETURN_KEY, productId); navigate({ to: '/auth' }); return; }
    action();
  }
  return <AppShell>
    <Link to="/" className="text-sm text-primary hover:underline">← Kembali ke Store</Link>
    <div className="mt-6 grid gap-8 min-[760px]:grid-cols-2">
      <div className="flex aspect-square items-center justify-center rounded-xl bg-secondary font-display text-7xl text-primary">{firstLetter(product.name)}</div>
      <section className="min-w-0">
        <Badge variant={product.product_type === 'DIGITAL' ? 'secondary' : 'outline'}>{product.product_type === 'DIGITAL' ? 'Digital' : 'Fisik'}</Badge>
        <h1 className="mt-3 break-words font-display text-3xl font-bold">{product.name}</h1>
        <p className="mt-3 font-display text-2xl font-bold">{rupiah(product.price)}</p>
        <p className="mt-4 whitespace-pre-wrap break-words text-muted-foreground">{product.description}</p>
        <div className="mt-6 flex items-center gap-3 border-y border-border py-4"><ChatAvatar name={sellerName} /><div className="min-w-0"><p className="text-xs text-muted-foreground">Dijual oleh</p><p className="break-words font-medium">{sellerName}</p></div></div>
        {mine ? <p className="mt-5 text-sm text-muted-foreground">Ini produkmu</p> : <div className="mt-5 flex flex-wrap gap-3">
          <Button disabled={chat.isPending || viewer.isPending || !product.seller_id} onClick={() => requireLogin(() => chat.mutate())}>Chat penjual</Button>
          <Button variant="outline" disabled={cart.isPending || viewer.isPending} onClick={() => requireLogin(() => cart.mutate())}>Tambah ke keranjang</Button>
        </div>}
        {!product.seller_id && <p className="mt-3 text-sm text-muted-foreground">Chat belum tersedia untuk produk ini.</p>}
      </section>
    </div>
  </AppShell>;
}
