import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const ensureMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { ensureAccountForUser } = await import("./account.server");
    await ensureAccountForUser(context.userId, context.claims?.email as string | undefined);
    return { ok: true };
  });
