import { createFileRoute } from "@tanstack/react-router";

/**
 * Midtrans payment notification (webhook) endpoint.
 * Configure this URL in the Midtrans dashboard:
 *   https://<your-app>/api/public/midtrans/notification
 *
 * Security: the SHA-512 signature is verified against the server key, the
 * status is re-fetched from Midtrans before anything is settled, and every
 * notification is recorded once so replays are ignored.
 */
export const Route = createFileRoute("/api/public/midtrans/notification")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let payload: Record<string, unknown>;
        try {
          payload = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ ok: false, message: "Invalid JSON" }, { status: 400 });
        }
        if (typeof payload["order_id"] !== "string") {
          return Response.json({ ok: false, message: "Missing order_id" }, { status: 400 });
        }
        try {
          const { applyMidtransOutcome } = await import("@/lib/marketplace.server");
          const result = await applyMidtransOutcome(payload as never, { trusted: false });
          return Response.json(result, { status: result.ok ? 200 : 400 });
        } catch (err) {
          console.error("midtrans notification failed", err);
          return Response.json({ ok: false, message: "Processing error" }, { status: 500 });
        }
      },
      GET: async () => Response.json({ ok: true, endpoint: "midtrans-notification" }),
    },
  },
});
