import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { validateProductPhotoPaths } from "./product-photos";

const productInput = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000),
  price: z.number().int().min(1).max(1000000000),
  productType: z.enum(["PHYSICAL", "DIGITAL"]),
  isRefundable: z.boolean(),
  stock: z.number().int().min(0).max(100000),
  photoPaths: z.array(z.string()).optional(),
});

export const createSellerProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => productInput.parse(input))
  .handler(async ({ context, data }) => {
    const photoPaths = validateProductPhotoPaths(context.userId, data.photoPaths);
    const { data: payoutProfile, error: payoutProfileError } = await context.supabase
      .from("seller_payout_profiles")
      .select("seller_id")
      .eq("seller_id", context.userId)
      .maybeSingle();
    if (payoutProfileError) throw new Error(payoutProfileError.message);
    if (!payoutProfile) throw new Error("Isi detail GoPay di halaman Pencairan sebelum menambahkan produk.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: setupError } = await supabaseAdmin.rpc("ensure_user_setup", {
      _user_id: context.userId,
      ...(context.claims?.email ? { _email: String(context.claims.email) } : {}),
    });
    if (setupError) throw new Error(setupError.message);
    // Auth-scoped insert: the database supplies seller_id from auth.uid().
    // Do not use the privileged client for product creation.
    const { data: product, error } = await context.supabase
      .from("products")
      .insert({
        name: data.name,
        description: data.description,
        price: data.price,
        product_type: data.productType,
        is_refundable: data.isRefundable,
        stock: data.stock,
        photo_paths: photoPaths,
      })
      .select("id,name,seller_id")
      .single();
    if (error) throw new Error(error.message);
    return product;
  });

export const getSellerOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [products, balance, history, payoutProfile] = await Promise.all([
      context.supabase.from("products").select("id,name,price,stock,is_active,product_type,created_at").eq("seller_id", context.userId).order("created_at", { ascending: false }),
      context.supabase.from("seller_balances").select("gross_sales,net_earnings,reserved_balance,available_balance,currency").eq("seller_id", context.userId).maybeSingle(),
      context.supabase.from("seller_earnings_ledger").select("id,type,direction,amount,balance_before,balance_after,reserved_before,reserved_after,reference_id,order_id,product_id,created_at").eq("seller_id", context.userId).order("created_at", { ascending: false }).limit(100),
      context.supabase.from("seller_payout_profiles").select("seller_id").eq("seller_id", context.userId).maybeSingle(),
    ]);
    if (products.error) throw new Error(products.error.message);
    if (balance.error) throw new Error(balance.error.message);
    if (history.error) throw new Error(history.error.message);
    if (payoutProfile.error) throw new Error(payoutProfile.error.message);
    return { products: products.data ?? [], balance: balance.data, history: history.data ?? [], hasPayoutProfile: Boolean(payoutProfile.data) };
  });