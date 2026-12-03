import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
export const getProduct = createServerFn({ method: 'GET' })
  .inputValidator((input: { productId: string }) => z.object({ productId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { publicProductClient } = await import('./products.server');
    const { data: product, error } = await publicProductClient().from('products')
      .select('id,name,description,price,product_type,is_refundable,stock,seller_id')
      .eq('id', data.productId).eq('is_active', true).maybeSingle();
    if (error) throw new Error('Produk tidak bisa dimuat.');
    if (!product) return null;
    const { readPublicProfiles } = await import('./chat.server');
    const [seller] = product.seller_id ? await readPublicProfiles([product.seller_id]) : [];
    return { ...product, seller: seller ?? null };
  });
