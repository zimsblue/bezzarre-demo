import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Same arguments as ensureAccountFor in marketplace.functions.ts.
export async function ensureAccountForUser(userId: string, email?: string | null) {
  const { error } = await supabaseAdmin.rpc("ensure_user_setup", {
    _user_id: userId,
    ...(email ? { _email: email } : {}),
  });
  if (error) throw new Error(error.message);
  const { data: profile, error: readError } = await supabaseAdmin.from("profiles")
    .select("email,display_name").eq("id", userId).single();
  if (readError) throw new Error(readError.message);
  if (profile.display_name === null && profile.email !== null) {
    const localPart = profile.email.split("@")[0] ?? "";
    const displayName = localPart.toLowerCase().replace(/(^|[^\p{L}\p{N}])(\p{L})/gu,
      (_match, separator: string, letter: string) => separator + letter.toUpperCase());
    const { error: updateError } = await supabaseAdmin.from("profiles")
      .update({ display_name: displayName }).eq("id", userId).is("display_name", null);
    if (updateError) throw new Error(updateError.message);
  }
}
