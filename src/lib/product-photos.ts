export const PRODUCT_PHOTOS_BUCKET = "product-photos";
export const MAX_PRODUCT_PHOTOS = 4;
const SUPABASE_URL = import.meta.env?.["VITE_SUPABASE_URL"] ?? "";

export function productPhotoUrl(path: string) {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return `${SUPABASE_URL}/storage/v1/object/public/${PRODUCT_PHOTOS_BUCKET}/${encoded}`;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Returns the paths in the given order, or throws "Foto tidak valid." */
export function validateProductPhotoPaths(userId: string, paths: readonly unknown[] | undefined): string[] {
  const list = paths ?? [];
  if (list.length > MAX_PRODUCT_PHOTOS) throw new Error("Foto tidak valid.");
  const pattern = new RegExp(`^${escapeRegExp(userId)}/[0-9a-f-]{36}\\.(jpg|jpeg|png|webp)$`, "i");
  const seen = new Set<string>();
  for (const path of list) {
    if (typeof path !== "string" || !pattern.test(path) || seen.has(path)) throw new Error("Foto tidak valid.");
    seen.add(path);
  }
  return [...seen];
}
