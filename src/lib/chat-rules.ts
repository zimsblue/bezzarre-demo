export const PUBLIC_PROFILE_COLUMNS = 'id,display_name';

export function validateMessage(body: string) {
  const trimmed = body.trim();
  if (Array.from(trimmed).length < 1 || Array.from(trimmed).length > 500) {
    throw new Error('Pesan harus berisi 1 sampai 500 karakter.');
  }
  return trimmed;
}

export function assertParticipant(conversation: { buyer_id: string; seller_id: string } | null, caller: string) {
  if (!conversation || (conversation.buyer_id !== caller && conversation.seller_id !== caller)) {
    throw new Error('Percakapan tidak ditemukan.');
  }
}

export function publicProfile(profile: { id: string; display_name: string | null }) {
  return { id: profile.id, display_name: profile.display_name };
}

export function validateDisplayName(name: string) {
  const trimmed = name.trim();
  const length = Array.from(trimmed).length;
  if (length < 2 || length > 40 || trimmed.includes('@')) {
    throw new Error('Nama harus 2 sampai 40 karakter dan tidak boleh mengandung @.');
  }
  return trimmed;
}
