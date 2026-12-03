export const CHAT_RETURN_KEY = 'chat-product-return';
export function productReturnId(value: string | null) {
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : null;
}
export function limitChatText(value: string) { return Array.from(value).slice(0, 500).join(''); }
export function chatTime(value: string) {
  return new Date(value).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}
export function firstLetter(name: string) { return Array.from(name.trim())[0]?.toLocaleUpperCase('id-ID') ?? 'P'; }
