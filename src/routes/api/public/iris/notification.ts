import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

export const Route = createFileRoute('/api/public/iris/notification')({
  server: { handlers: {
    POST: async ({ request }) => {
      const body = await request.text();
      if (body.length > 32768) return new Response('Payload too large', { status: 413 });
      const { verifyIrisNotification } = await import('@/lib/iris.server');
      if (!(await verifyIrisNotification(body, request.headers.get('Iris-Signature')))) {
        return new Response('Invalid signature', { status: 401 });
      }
      let payload: unknown;
      try { payload = JSON.parse(body); } catch { return new Response('Invalid JSON', { status: 400 }); }
      const parsed = z.object({ reference_no: z.string().min(3), status: z.enum(['queued','processed','completed','failed','rejected']), amount: z.union([z.string(),z.number()]) }).safeParse(payload);
      if (!parsed.success) return new Response('Invalid payload', { status: 400 });
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      const { data: withdrawal, error } = await supabaseAdmin.from('withdrawal_requests').select('id,amount,fee,status,payout_channel').eq('provider_reference', parsed.data.reference_no).maybeSingle();
      if (error) return new Response('Temporary error', { status: 503 });
      if (!withdrawal || withdrawal.payout_channel !== 'iris_sandbox') return new Response('Unknown reference', { status: 404 });
      if (Number(parsed.data.amount) !== withdrawal.amount-withdrawal.fee) return new Response('Amount mismatch', { status: 400 });
      if (['paid','failed','rejected'].includes(withdrawal.status)) return new Response('ok');
      if (withdrawal.status !== 'processing') return new Response('Invalid state', { status: 409 });
      if (parsed.data.status === 'completed') {
        const { error: settleError } = await supabaseAdmin.rpc('finalize_seller_withdrawal', { _id: withdrawal.id, _reference: parsed.data.reference_no, _channel: 'iris_sandbox' });
        if (settleError) return new Response('Temporary error', { status: 503 });
      } else if (['failed','rejected'].includes(parsed.data.status)) {
        const { error: failError } = await supabaseAdmin.rpc('review_seller_withdrawal', { _id: withdrawal.id, _action: 'fail', _reason: `Iris: ${parsed.data.status}` });
        if (failError) return new Response('Temporary error', { status: 503 });
      }
      return new Response('ok');
    },
  } },
});
