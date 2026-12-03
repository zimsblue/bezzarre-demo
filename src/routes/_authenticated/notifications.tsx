import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getNotifications } from "@/lib/notifications.functions";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({ meta: [
    { title: "Notifikasi dana — Bezzarre" },
    { name: "description", content: "Kabar pencairan dana penjual dan refund ke GoPay di Bezzarre." },
    { property: "og:title", content: "Notifikasi dana — Bezzarre" },
    { property: "og:description", content: "Kabar pencairan dana penjual dan refund ke GoPay di Bezzarre." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const fetchList = useServerFn(getNotifications);
  const { data, isLoading, error } = useQuery({ queryKey: ["notifications"], queryFn: () => fetchList() });
  return (
    <AppShell>
      <Card>
        <CardHeader><CardTitle>Notifikasi dana</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? <p className="text-sm text-muted-foreground">Memuat...</p>
            : error ? <p className="text-sm text-destructive">Gagal memuat notifikasi.</p>
            : !data?.length ? <p className="text-sm text-muted-foreground">Belum ada notifikasi.</p>
            : (
              <ul className="divide-y divide-border">
                {data.map((n) => (
                  <li key={n.id} className="py-3">
                    <p className="text-sm">{n.message}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(n.at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" })} WIB
                    </p>
                  </li>
                ))}
              </ul>
            )}
        </CardContent>
      </Card>
    </AppShell>
  );
}
