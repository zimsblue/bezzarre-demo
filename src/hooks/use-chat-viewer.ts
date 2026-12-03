import { useQuery } from '@tanstack/react-query';
import { useHydrated } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { supabase } from '@/integrations/supabase/client';
import { getMyChatProfile } from '@/lib/chat.functions';
export function useChatViewer() {
  const hydrated = useHydrated();
  const profile = useServerFn(getMyChatProfile);
  return useQuery({ queryKey: ['chat-viewer'], enabled: hydrated, queryFn: async () => {
    const { data } = await supabase.auth.getSession();
    return data.session ? profile() : null;
  } });
}
