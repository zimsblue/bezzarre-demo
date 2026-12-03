import { firstLetter } from '@/lib/chat-ui';
export function ChatAvatar({ name, small = false }: { name: string; small?: boolean }) {
  return <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-secondary font-semibold text-primary ${small ? 'size-7 text-xs' : 'size-11 text-lg'}`}>{firstLetter(name)}</span>;
}
