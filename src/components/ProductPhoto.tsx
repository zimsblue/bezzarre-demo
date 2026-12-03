import { firstLetter } from '@/lib/chat-ui';
import { productPhotoUrl } from '@/lib/product-photos';

export function ProductPhoto({ name, path, className = '' }: { name: string; path?: string | undefined; className?: string }) {
  return <div className={`flex items-center justify-center overflow-hidden bg-secondary font-display font-bold text-primary ${className}`}>
    {path ? <img src={productPhotoUrl(path)} alt={name} loading="lazy" className="h-full w-full object-cover" /> : firstLetter(name)}
  </div>;
}