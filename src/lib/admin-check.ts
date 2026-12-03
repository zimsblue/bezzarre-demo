type RoleQuery = {
  select: (columns: string) => RoleQuery;
  eq: (column: string, value: string) => RoleQuery;
  maybeSingle: () => PromiseLike<{ data: unknown; error: unknown }>;
};
type RoleClient = { from: (table: 'user_roles') => unknown };

// Reads only the caller's own role row with the user-scoped client (RLS "read own roles").
export async function assertAdmin(userId: string, supabase: RoleClient) {
  const query = supabase.from('user_roles') as RoleQuery;
  const { data, error } = await query.select('role').eq('user_id', userId).eq('role', 'admin').maybeSingle();
  if (error || !data) throw new Error('Administrator access required');
}
