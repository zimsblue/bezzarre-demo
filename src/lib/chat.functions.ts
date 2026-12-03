import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { assertParticipant, validateDisplayName, validateMessage } from './chat-rules';

const uuid = z.string().uuid('ID tidak valid.');
const conversationInput = z.object({ conversationId: uuid });
const conversationColumns = 'id,product_id,buyer_id,seller_id,created_at,last_message_at,product:products(id,name,price)';
const messageColumns = 'id,conversation_id,sender_id,body,created_at,read_at';

export const startConversation = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { productId: string }) => z.object({ productId: uuid }).parse(input))
  .handler(async ({ data, context }) => {
    const { ensureAccountForUser } = await import('./account.server');
    await ensureAccountForUser(context.userId, context.claims?.email as string | undefined);
    const { data: product, error } = await context.supabase.from('products')
      .select('id,is_active,seller_id').eq('id', data.productId).maybeSingle();
    if (error || !product?.is_active || !product.seller_id) throw new Error('Produk tidak tersedia untuk chat.');
    if (product.seller_id === context.userId) throw new Error('Kamu tidak bisa menghubungi diri sendiri.');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error: insertError } = await supabaseAdmin.from('conversations').upsert({
      product_id: product.id, buyer_id: context.userId, seller_id: product.seller_id,
    }, { onConflict: 'product_id,buyer_id', ignoreDuplicates: true });
    if (insertError) throw new Error('Percakapan tidak bisa dibuat.');
    const { data: conversation, error: readError } = await context.supabase.from('conversations')
      .select('id').eq('product_id', product.id).eq('buyer_id', context.userId).single();
    if (readError) throw new Error('Percakapan tidak ditemukan.');
    return { id: conversation.id };
  });

export const listConversations = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from('conversations')
      .select(`${conversationColumns},messages(${messageColumns})`)
      .order('last_message_at', { ascending: false }).limit(100)
      .order('created_at', { referencedTable: 'messages', ascending: false })
      .limit(1, { referencedTable: 'messages' });
    if (error) throw new Error('Daftar percakapan tidak bisa dimuat.');
    const rows = data ?? [];
    if (!rows.length) return [];
    const { data: counts, error: countError } = await context.supabase.from('conversations')
      .select('id,messages(count)').in('id', rows.map(row => row.id))
      .neq('messages.sender_id', context.userId).is('messages.read_at', null);
    if (countError) throw new Error('Jumlah pesan belum dibaca tidak bisa dimuat.');
    const ids = [...new Set(rows.map(row => row.buyer_id === context.userId ? row.seller_id : row.buyer_id))];
    const { readPublicProfiles } = await import('./chat.server');
    const profiles: { id: string; display_name: string | null }[] = [];
    for (let i = 0; i < ids.length; i += 50) profiles.push(...await readPublicProfiles(ids.slice(i, i + 50)));
    return rows.map(row => {
      const counterpartId = row.buyer_id === context.userId ? row.seller_id : row.buyer_id;
      const latest = row.messages[0];
      return {
        id: row.id, product: row.product, product_id: row.product_id,
        counterpart: profiles.find(profile => profile.id === counterpartId) ?? { id: counterpartId, display_name: null },
        created_at: row.created_at, last_message_at: row.last_message_at,
        last_message: latest ? { body: latest.body, created_at: latest.created_at } : null,
        unread_count: counts?.find(count => count.id === row.id)?.messages[0]?.count ?? 0,
      };
    });
  });

export const getConversation = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => z.object({ id: uuid }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: conversation, error } = await context.supabase.from('conversations')
      .select(conversationColumns).eq('id', data.id).maybeSingle();
    if (error) throw new Error('Percakapan tidak ditemukan.');
    assertParticipant(conversation, context.userId);
    if (!conversation) throw new Error('Percakapan tidak ditemukan.');
    const { data: messages, error: messageError } = await context.supabase.from('messages')
      .select(messageColumns).eq('conversation_id', data.id).order('created_at', { ascending: true }).limit(200);
    if (messageError) throw new Error('Pesan tidak bisa dimuat.');
    const { readPublicProfiles } = await import('./chat.server');
    const counterpartId = conversation.buyer_id === context.userId ? conversation.seller_id : conversation.buyer_id;
    const [counterpart] = await readPublicProfiles([counterpartId]);
    // Reports are service-only; participant access was verified above and the read stays caller-scoped.
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: report, error: reportError } = await supabaseAdmin.from('message_reports')
      .select('id').eq('conversation_id', data.id).eq('reporter_id', context.userId).maybeSingle();
    if (reportError) throw new Error('Laporan tidak bisa dimuat.');
    return { ...conversation, viewer_id: context.userId, reported: Boolean(report), counterpart: counterpart ?? { id: counterpartId, display_name: null }, messages: messages ?? [] };
  });

export const sendMessage = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { conversationId: string; body: string }) =>
    z.object({ conversationId: uuid, body: z.string() }).parse(input))
  .handler(async ({ data, context }) => {
    const body = validateMessage(data.body);
    const { data: conversation } = await context.supabase.from('conversations')
      .select('buyer_id,seller_id').eq('id', data.conversationId).maybeSingle();
    assertParticipant(conversation, context.userId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: message, error } = await supabaseAdmin.rpc('send_chat_message', {
      _caller: context.userId, _conversation: data.conversationId, _body: body,
    });
    if (error) throw new Error(error.message);
    return message;
  });

export const markConversationRead = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { conversationId: string }) => conversationInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: conversation } = await context.supabase.from('conversations')
      .select('buyer_id,seller_id').eq('id', data.conversationId).maybeSingle();
    assertParticipant(conversation, context.userId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error } = await supabaseAdmin.from('messages').update({ read_at: new Date().toISOString() })
      .eq('conversation_id', data.conversationId).neq('sender_id', context.userId).is('read_at', null);
    if (error) throw new Error('Pesan tidak bisa ditandai dibaca.');
    return { ok: true };
  });

export const getUnreadCount = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { count, error } = await context.supabase.from('messages').select('id', { count: 'exact', head: true })
      .neq('sender_id', context.userId).is('read_at', null);
    if (error) throw new Error('Jumlah pesan belum dibaca tidak bisa dimuat.');
    return { count: count ?? 0 };
  });

export const reportConversation = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { conversationId: string; reason: string; note?: string }) => z.object({
    conversationId: uuid, reason: z.enum(['penipuan', 'bahasa_kasar', 'spam', 'lainnya'], { message: 'Alasan laporan tidak valid.' }),
    note: z.string().refine(value => Array.from(value).length <= 500, 'Catatan maksimal 500 karakter.').optional(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: conversation } = await context.supabase.from('conversations')
      .select('buyer_id,seller_id').eq('id', data.conversationId).maybeSingle();
    assertParticipant(conversation, context.userId);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error } = await supabaseAdmin.from('message_reports').upsert({
      conversation_id: data.conversationId, reporter_id: context.userId, reason: data.reason, note: data.note ?? null,
    }, { onConflict: 'conversation_id,reporter_id', ignoreDuplicates: true });
    if (error) throw new Error('Laporan tidak bisa disimpan.');
    return { ok: true };
  });

export const updateDisplayName = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { name: string }) => {
    const data = z.object({ name: z.string() }).parse(input);
    return { name: validateDisplayName(data.name) };
  })
  .handler(async ({ data, context }) => {
    const { ensureAccountForUser } = await import('./account.server');
    await ensureAccountForUser(context.userId, context.claims?.email as string | undefined);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error } = await supabaseAdmin.from('profiles').update({ display_name: data.name }).eq('id', context.userId);
    if (error) throw new Error('Nama tampilan tidak bisa disimpan.');
    return { ok: true };
  });

export const getPublicProfiles = createServerFn({ method: 'GET' })
  .inputValidator((input: { ids: string[] }) => z.object({ ids: z.array(uuid).max(50, 'Maksimal 50 profil sekali baca.') }).parse(input))
  .handler(async ({ data }) => {
    const { readPublicProfiles } = await import('./chat.server');
const { publicProductClient } = await import('./products.server');
    if (!data.ids.length) return [];
    const { data: products, error } = await publicProductClient().from('products')
      .select('seller_id').eq('is_active', true).in('seller_id', data.ids);
    if (error) throw new Error('Profil tidak bisa dimuat.');
    const ids = [...new Set((products ?? []).flatMap(product => product.seller_id ? [product.seller_id] : []))];
    return readPublicProfiles(ids);
  });

export const getMyChatProfile = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { ensureAccountForUser } = await import('./account.server');
    await ensureAccountForUser(context.userId, context.claims?.email as string | undefined);
    const { data, error } = await context.supabase.from('profiles')
      .select('id,display_name').eq('id', context.userId).single();
    if (error) throw new Error('Nama tampilan tidak bisa dimuat.');
    return data;
  });
