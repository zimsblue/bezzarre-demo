/** Server-only AES-GCM encryption; the raw bank number never enters the database or responses. */
export async function encryptAccountNumber(number: string): Promise<string> {
  const secret = process.env['SELLER_PAYOUT_ENCRYPTION_KEY'];
  if (!secret) throw new Error('Payout encryption is not configured');
  const keyBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(number));
  return `v1:${Buffer.from(iv).toString('base64')}:${Buffer.from(encrypted).toString('base64')}`;
}

export async function decryptAccountNumber(value: string): Promise<string> {
  const secret = process.env['SELLER_PAYOUT_ENCRYPTION_KEY'];
  if (!secret) throw new Error('Payout encryption is not configured');
  const [version, iv, ciphertext] = value.split(':');
  if (version !== 'v1' || !iv || !ciphertext) throw new Error('Invalid encrypted account');
  const keyBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
  const result = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(iv, 'base64') }, key, Buffer.from(ciphertext, 'base64'));
  return new TextDecoder().decode(result);
}
