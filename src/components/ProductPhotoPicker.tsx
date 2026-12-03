import { useRef } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { preparePhoto, validatePhotoFiles, type PreparedPhoto } from '@/lib/product-photo-upload';

export function ProductPhotoPicker({ photos, onChange, busy, preparing, onPreparing }: { photos: PreparedPhoto[]; onChange: (photos: PreparedPhoto[]) => void; busy: boolean; preparing: boolean; onPreparing: (busy: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null);
  async function add(files: File[]) {
    if (busy || preparing) return;
    try {
      validatePhotoFiles(files, photos.length);
      onPreparing(true);
      const prepared = await Promise.all(files.map(preparePhoto));
      onChange([...photos, ...prepared]);
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Foto tidak bisa diproses.'); }
    finally { onPreparing(false); }
  }
  return <div className="space-y-3">
    <p className="text-sm">Foto produk</p>
    <div className="rounded-lg border border-dashed border-border p-4 text-center" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void add(Array.from(event.dataTransfer.files)); }}>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden aria-label="Foto produk" disabled={busy || preparing} onChange={event => { void add(Array.from(event.target.files ?? [])); event.target.value = ''; }} />
      <Button type="button" variant="outline" disabled={busy || preparing || photos.length >= 4} onClick={() => input.current?.click()}><ImagePlus />Pilih foto</Button>
      <p className="mt-2 text-xs text-muted-foreground">Maks. 4 foto, JPG/PNG/WebP, 3 MB per foto. Foto pertama menjadi sampul.</p>
      <p className="mt-1 text-xs text-muted-foreground">Produk dengan foto lebih cepat laku.</p>
      {preparing && <p role="status" className="mt-2 text-sm text-muted-foreground">Memproses foto…</p>}
    </div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{photos.map((photo, index) => <div key={photo.id} className="min-w-0 space-y-2">
      <div className="relative aspect-square overflow-hidden rounded-lg"><img src={photo.preview} alt={`Foto produk ${index + 1}`} className="h-full w-full object-cover" />
        <Button type="button" size="icon" variant="secondary" className="absolute right-1 top-1" title="Hapus foto" aria-label={`Hapus foto ${index + 1}`} disabled={busy || preparing} onClick={() => onChange(photos.filter(item => item.id !== photo.id))}><X /></Button>
      </div>
      {index === 0 ? <p className="text-center text-xs font-medium">Sampul</p> : <Button type="button" size="sm" variant="outline" className="w-full whitespace-normal" disabled={busy || preparing} onClick={() => onChange([photo, ...photos.filter(item => item.id !== photo.id)])}>Jadikan sampul</Button>}
    </div>)}</div>
  </div>;
}