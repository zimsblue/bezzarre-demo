import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { ensureMyAccount } from "@/lib/account.functions";

let accountEnsured = false;

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    if (!accountEnsured) {
      accountEnsured = true;
      ensureMyAccount().catch((e) => {
        accountEnsured = false;
        console.error("ensureMyAccount failed", e);
      });
    }
    return { user: data.user };
  },
  component: () => <Outlet />,
});
