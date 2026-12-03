import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { PUBLIC_PROFILE_COLUMNS, publicProfile } from './chat-rules';

export async function readPublicProfiles(ids: string[]) {
  if (ids.length > 50) throw new Error('Maksimal 50 profil sekali baca.');
  if (ids.length === 0) return [];
  const { data, error } = await supabaseAdmin.from('profiles').select(PUBLIC_PROFILE_COLUMNS).in('id', ids);
  if (error) throw new Error('Profil tidak bisa dimuat.');
  return (data ?? []).map(publicProfile);
}
