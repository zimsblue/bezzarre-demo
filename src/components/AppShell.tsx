import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getUnreadCount } from "@/lib/chat.functions";
import { Badge } from "@/components/ui/badge";
import { BeeLogo } from "@/components/BeeLogo";
import { cn } from "@/lib/utils";

const links = [
  { to: "/", label: "Store" },
  { to: "/cart", label: "Cart" },
  { to: "/orders", label: "Orders" },
  { to: "/refunds", label: "Refunds" },
  { to: "/seller", label: "Seller" },
  { to: "/payouts", label: "Payouts" },
  { to: "/notifications", label: "Notifikasi" },
  { to: "/chat", label: "Chat" },
];

export function AppShell({ children, wide }: { children: ReactNode; wide?: boolean }) {
  const [email, setEmail] = useState<string | null>(null);
  const navigate = useNavigate();
  const unread = useServerFn(getUnreadCount);
  const { data: unreadData } = useQuery({ queryKey: ["chat-unread", email], queryFn: () => unread(), enabled: Boolean(email), refetchInterval: 15000 });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) =>
      setEmail(session?.user.email ?? null),
    );
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background">
        <div className={cn("mx-auto flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3", wide ? "max-w-[1040px] 2xl:max-w-[1440px]" : "max-w-[1040px]")}>
          <Link to="/" className="font-display text-lg font-bold tracking-tight text-foreground">
            <BeeLogo />{ " " }Be<span className="text-accent">zzarre</span>
          </Link>
          <nav className="flex flex-1 flex-wrap items-center gap-1">
            {links.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className="rounded-lg px-3.5 py-2 text-sm text-muted-foreground transition-colors duration-150 hover:text-primary [&.active]:bg-secondary [&.active]:font-semibold [&.active]:text-primary"
                activeOptions={{ exact: l.to === "/" }}
              >
                {l.label}
                {l.to === "/chat" && email && (unreadData?.count ?? 0) > 0 && <Badge className="ml-1 px-1.5">{unreadData?.count}</Badge>}
              </Link>
            ))}
          </nav>
          {email ? (
            <div className="flex items-center gap-3">
              <span className="hidden text-xs text-muted-foreground sm:inline">{email}</span>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  await supabase.auth.signOut();
                  navigate({ to: "/auth" });
                }}
              >
                Sign out
              </Button>
            </div>
          ) : (
            <Button size="sm" onClick={() => navigate({ to: "/auth" })}>
              Sign in
            </Button>
          )}
        </div>
      </header>
      <main className={cn("mx-auto px-4 py-8", wide ? "max-w-[1040px] 2xl:max-w-[1440px]" : "max-w-[1040px]")}>{children}</main>
    </div>
  );
}
