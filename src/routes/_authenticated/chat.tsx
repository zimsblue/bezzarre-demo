import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { queryOptions, useSuspenseQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { listConversations, getConversation, markConversationRead, sendMessage, reportConversation } from '@/lib/chat.functions';
import { chatTime, limitChatText, productReturnId } from '@/lib/chat-ui';
import { AppShell } from '@/components/AppShell';
import { ChatAvatar } from '@/components/ChatAvatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { rupiah } from '@/lib/format';
const conversationsOptions = queryOptions({ queryKey: ['chat-conversations'], queryFn: () => listConversations(), refetchInterval: 5000 });
const conversationOptions = (id: string) => queryOptions({ queryKey: ['chat-conversation', id], queryFn: () => getConversation({ data: { id } }), refetchInterval: 5000 });
export const Route = createFileRoute('/_authenticated/chat')({
  validateSearch: (search: Record<string, unknown>): { c?: string } => typeof search['c'] === 'string' ? { c: search['c'] } : {},
  loaderDeps: ({ search }) => ({ c: search.c }),
  loader: async ({ context, deps }) => {
    await context.queryClient.ensureQueryData(conversationsOptions);
    const id = productReturnId(deps.c ?? null);
    if (id) await context.queryClient.ensureQueryData(conversationOptions(id));
  },
  head: () => ({ meta: [{ title: 'Chat pembeli dan penjual — Bezzarre' }, { name: 'description', content: 'Percakapan pembeli dan penjual tentang produk di Bezzarre.' }, { property: 'og:title', content: 'Chat pembeli dan penjual — Bezzarre' }, { property: 'og:description', content: 'Percakapan pembeli dan penjual tentang produk di Bezzarre.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }),
  component: ChatPage,
  errorComponent: () => <AppShell><p role="alert">Percakapan tidak bisa dimuat atau tidak tersedia untukmu.</p><Link to="/chat" search={{}} className="text-primary underline">Kembali ke Chat</Link></AppShell>,
  notFoundComponent: () => <AppShell><p>Percakapan tidak ditemukan.</p></AppShell>,
});
function ChatPage() {
  const { c } = Route.useSearch();
  const { data: conversations } = useSuspenseQuery(conversationsOptions);
  const selected = productReturnId(c ?? null);
  return <AppShell>
    <h1 className="mb-4 font-display text-2xl font-bold">Chat</h1>
    <div className="grid h-[min(760px,75dvh)] min-h-[420px] overflow-hidden border border-border bg-card md:grid-cols-[280px_minmax(0,1fr)]">
      <aside aria-label="Daftar percakapan" className={`min-h-0 overflow-y-auto border-border md:border-r ${c ? 'hidden md:block' : ''}`}>
        {!conversations.length && <p className="p-5 text-sm text-muted-foreground">Belum ada percakapan. Buka produk di Store, lalu klik Chat penjual.</p>}
        {conversations.map(conversation => {
          const name = conversation.counterpart.display_name || 'Penjual';
          return <Link key={conversation.id} to="/chat" search={{ c: conversation.id }} className={`flex items-start gap-3 border-b border-border p-4 transition-colors hover:bg-secondary ${selected === conversation.id ? 'bg-secondary' : ''}`}>
            <ChatAvatar name={name} />
            <div className="min-w-0 flex-1"><div className="flex gap-2"><span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span><time className="shrink-0 text-xs text-muted-foreground">{chatTime(conversation.last_message_at)} WIB</time></div>
              <p className="truncate text-xs text-muted-foreground">{conversation.product?.name ?? 'Produk'}</p>
              <div className="mt-1 flex items-center gap-2"><p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{conversation.last_message?.body ?? 'Belum ada pesan.'}</p>{conversation.unread_count > 0 && <Badge className="shrink-0 px-1.5">{conversation.unread_count}</Badge>}</div>
            </div>
          </Link>;
        })}
      </aside>
      <section aria-label="Percakapan" className={`min-h-0 min-w-0 ${c ? '' : 'hidden md:block'}`}>
        {selected ? <Conversation key={selected} id={selected} /> : <p className="p-5 text-sm text-muted-foreground">{c ? 'Percakapan tidak ditemukan.' : 'Pilih percakapan.'}</p>}
      </section>
    </div>
  </AppShell>;
}
function Conversation({ id }: { id: string }) {
  const { data } = useSuspenseQuery(conversationOptions(id));
  const qc = useQueryClient();
  const navigate = useNavigate();
  const send = useServerFn(sendMessage);
  const read = useServerFn(markConversationRead);
  const report = useServerFn(reportConversation);
  const [body, setBody] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState('penipuan');
  const [note, setNote] = useState('');
  const scrolling = useRef<HTMLDivElement>(null);
  const marked = useRef(false);
  const name = data.counterpart.display_name || 'Penjual';
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['chat-conversation', id] });
    qc.invalidateQueries({ queryKey: ['chat-conversations'] });
    qc.invalidateQueries({ queryKey: ['chat-unread'] });
  };
  const readMutation = useMutation({ mutationFn: () => read({ data: { conversationId: id } }), onSuccess: refresh, onError: () => { marked.current = false; toast.error('Pesan tidak bisa ditandai dibaca.'); } });
  const sendMutation = useMutation({ mutationFn: (text: string) => send({ data: { conversationId: id, body: text } }), onSuccess: () => { setBody(''); refresh(); }, onError: (error: Error) => toast.error(error.message) });
  const reportMutation = useMutation({ mutationFn: () => report({ data: { conversationId: id, reason, note } }), onSuccess: () => { setReportOpen(false); toast.success('Laporan terkirim ke admin.'); refresh(); }, onError: (error: Error) => toast.error(error.message) });
  const unread = data.messages.some(message => message.sender_id !== data.viewer_id && !message.read_at);
  const markRead = readMutation.mutate;
  const reading = readMutation.isPending;
  useEffect(() => {
    if ((!marked.current || unread) && !reading) { marked.current = true; markRead(); }
  }, [id, unread, reading, markRead]);
  const lastMessage = data.messages.at(-1)?.id;
  useEffect(() => { if (scrolling.current) scrolling.current.scrollTop = scrolling.current.scrollHeight; }, [lastMessage]);
  function submit() { if (body.trim() && !sendMutation.isPending) sendMutation.mutate(body); }
  return <div className="flex h-full min-h-0 flex-col">
    <header className="flex shrink-0 items-center gap-3 border-b border-border p-3">
      <Button variant="ghost" size="icon" title="Kembali ke percakapan" aria-label="Kembali ke percakapan" className="md:hidden" onClick={() => navigate({ to: '/chat', search: {} })}><ArrowLeft /></Button>
      <ChatAvatar name={name} /><h2 className="min-w-0 flex-1 break-words text-sm font-semibold">{name}</h2>
      <Button variant="outline" size="sm" onClick={() => setReportOpen(true)} disabled={data.reported}>Laporkan</Button>
    </header>
    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-secondary px-4 py-3 text-sm"><div className="min-w-0"><p className="truncate font-medium">{data.product?.name ?? 'Produk'}</p><p className="text-muted-foreground">{rupiah(data.product?.price ?? 0)}</p></div><Link to="/products/$productId" params={{ productId: data.product_id }} className="shrink-0 text-primary underline">Lihat produk</Link></div>
    {data.reported && <p className="shrink-0 border-b border-border px-4 py-2 text-xs text-muted-foreground">Percakapan ini sudah dilaporkan ke admin.</p>}
    <div ref={scrolling} aria-label="Pesan" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      {!data.messages.length && <p className="text-center text-sm text-muted-foreground">Mulai percakapan dengan {name}.</p>}
      {data.messages.map(message => <div key={message.id} className={`flex ${message.sender_id === data.viewer_id ? 'justify-end' : 'justify-start'}`}><div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${message.sender_id === data.viewer_id ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground'}`}><p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.body}</p><time className="mt-1 block text-right text-[10px] opacity-80">{chatTime(message.created_at)}</time></div></div>)}
    </div>
    <div className="shrink-0 border-t border-border p-3">
      <p className="mb-3 text-xs text-muted-foreground">Demi keamanan, lakukan pembayaran lewat aplikasi, bukan transfer langsung.</p>
      <form className="flex items-end gap-2" onSubmit={event => { event.preventDefault(); submit(); }}>
        <div className="min-w-0 flex-1"><Textarea aria-label="Pesan" rows={2} className="max-h-32 resize-none" value={body} disabled={sendMutation.isPending} onChange={event => setBody(limitChatText(event.target.value))} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); } }} /><p className="mt-1 text-right text-xs text-muted-foreground">{Array.from(body).length}/500</p></div>
        <Button type="submit" disabled={!body.trim() || sendMutation.isPending}>Kirim</Button>
      </form>
    </div>
    <Dialog open={reportOpen} onOpenChange={setReportOpen}><DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-lg"><DialogHeader><DialogTitle>Laporkan percakapan</DialogTitle><DialogDescription>Pilih alasan laporan.</DialogDescription></DialogHeader>
      <form className="space-y-4" onSubmit={event => { event.preventDefault(); reportMutation.mutate(); }}>
        <RadioGroup value={reason} onValueChange={setReason}>{[['penipuan','Penipuan'],['bahasa_kasar','Bahasa kasar'],['spam','Spam'],['lainnya','Lainnya']].map(([value, label]) => value && <div key={value} className="flex items-center gap-2"><RadioGroupItem id={`report-${value}`} value={value} /><Label htmlFor={`report-${value}`}>{label}</Label></div>)}</RadioGroup>
        <Label htmlFor="report-note">Catatan (opsional)</Label><Textarea id="report-note" value={note} onChange={event => setNote(limitChatText(event.target.value))} />
        <Button type="submit" disabled={reportMutation.isPending}>Kirim laporan</Button>
      </form>
    </DialogContent></Dialog>
  </div>;
}
