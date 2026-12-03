export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      cart_items: {
        Row: {
          created_at: string
          id: string
          product_id: string
          quantity: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          quantity?: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          quantity?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          buyer_id: string
          created_at: string
          id: string
          last_message_at: string
          product_id: string
          seller_id: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          created_at?: string
          id?: string
          last_message_at?: string
          product_id: string
          seller_id: string
        }
        Update: {
          buyer_id?: string
          created_at?: string
          id?: string
          last_message_at?: string
          product_id?: string
          seller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reports: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          note: string | null
          reason: string
          reporter_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          note?: string | null
          reason: string
          reporter_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          note?: string | null
          reason?: string
          reporter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reports_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          read_at: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_disputes: {
        Row: {
          closed_at: string | null
          created_at: string
          id: string
          order_id: string
          reason: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          id?: string
          order_id: string
          reason: string
          status?: string
          user_id: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          id?: string
          order_id?: string
          reason?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_disputes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_disputes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          is_refundable: boolean
          line_total: number
          order_id: string
          product_id: string | null
          product_name: string
          product_type: Database["public"]["Enums"]["product_type"]
          quantity: number
          seller_id: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_refundable?: boolean
          line_total: number
          order_id: string
          product_id?: string | null
          product_name: string
          product_type: Database["public"]["Enums"]["product_type"]
          quantity: number
          seller_id?: string | null
          unit_price: number
        }
        Update: {
          created_at?: string
          id?: string
          is_refundable?: boolean
          line_total?: number
          order_id?: string
          product_id?: string | null
          product_name?: string
          product_type?: Database["public"]["Enums"]["product_type"]
          quantity?: number
          seller_id?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          note: string | null
          order_number: string
          paid_at: string | null
          payment_method: Database["public"]["Enums"]["payment_provider"] | null
          service_fee: number
          status: Database["public"]["Enums"]["order_status"]
          total_amount: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          note?: string | null
          order_number: string
          paid_at?: string | null
          payment_method?:
            | Database["public"]["Enums"]["payment_provider"]
            | null
          service_fee?: number
          status?: Database["public"]["Enums"]["order_status"]
          total_amount: number
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          note?: string | null
          order_number?: string
          paid_at?: string | null
          payment_method?:
            | Database["public"]["Enums"]["payment_provider"]
            | null
          service_fee?: number
          status?: Database["public"]["Enums"]["order_status"]
          total_amount?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      payment_notifications: {
        Row: {
          created_at: string
          id: string
          notification_key: string
          payload: NonNullable<Json>
          payment_reference: string
          processed: boolean
          transaction_status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notification_key: string
          payload: NonNullable<Json>
          payment_reference: string
          processed?: boolean
          transaction_status?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          notification_key?: string
          payload?: NonNullable<Json>
          payment_reference?: string
          processed?: boolean
          transaction_status?: string | null
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          midtrans_payment_type: string | null
          midtrans_transaction_id: string | null
          order_id: string | null
          paid_at: string | null
          payment_reference: string
          provider: Database["public"]["Enums"]["payment_provider"]
          purpose: Database["public"]["Enums"]["payment_purpose"]
          raw_notification: Json | null
          redirect_url: string | null
          snap_token: string | null
          status: Database["public"]["Enums"]["payment_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          midtrans_payment_type?: string | null
          midtrans_transaction_id?: string | null
          order_id?: string | null
          paid_at?: string | null
          payment_reference: string
          provider: Database["public"]["Enums"]["payment_provider"]
          purpose: Database["public"]["Enums"]["payment_purpose"]
          raw_notification?: Json | null
          redirect_url?: string | null
          snap_token?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          midtrans_payment_type?: string | null
          midtrans_transaction_id?: string | null
          order_id?: string | null
          paid_at?: string | null
          payment_reference?: string
          provider?: Database["public"]["Enums"]["payment_provider"]
          purpose?: Database["public"]["Enums"]["payment_purpose"]
          raw_notification?: Json | null
          redirect_url?: string | null
          snap_token?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_admin_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          detail: NonNullable<Json>
          id: string
          seller_id: string | null
          withdrawal_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          seller_id?: string | null
          withdrawal_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          seller_id?: string | null
          withdrawal_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payout_admin_audit_withdrawal_id_fkey"
            columns: ["withdrawal_id"]
            isOneToOne: false
            referencedRelation: "withdrawal_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_fee_revenue: {
        Row: {
          amount: number
          created_at: string
          id: string
          reference_id: string
          withdrawal_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          reference_id: string
          withdrawal_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          reference_id?: string
          withdrawal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_fee_revenue_withdrawal_id_fkey"
            columns: ["withdrawal_id"]
            isOneToOne: true
            referencedRelation: "withdrawal_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          is_refundable: boolean
          name: string
          photo_paths: string[]
          price: number
          product_type: Database["public"]["Enums"]["product_type"]
          seller_id: string | null
          stock: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_refundable?: boolean
          name: string
          photo_paths?: string[]
          price: number
          product_type?: Database["public"]["Enums"]["product_type"]
          seller_id?: string | null
          stock?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_refundable?: boolean
          name?: string
          photo_paths?: string[]
          price?: number
          product_type?: Database["public"]["Enums"]["product_type"]
          seller_id?: string | null
          stock?: number
        }
        Relationships: [
          {
            foreignKeyName: "products_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          email: string | null
          full_name: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          full_name?: string | null
          id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
        }
        Relationships: []
      }
      refunds: {
        Row: {
          amount: number
          completed_at: string | null
          id: string
          order_id: string
          payout_account_encrypted: string | null
          payout_account_last4: string | null
          payout_holder_name: string | null
          processed_at: string | null
          reason: string | null
          refund_reference: string
          rejection_reason: string | null
          requested_at: string
          status: Database["public"]["Enums"]["refund_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          completed_at?: string | null
          id?: string
          order_id: string
          payout_account_encrypted?: string | null
          payout_account_last4?: string | null
          payout_holder_name?: string | null
          processed_at?: string | null
          reason?: string | null
          refund_reference: string
          rejection_reason?: string | null
          requested_at?: string
          status?: Database["public"]["Enums"]["refund_status"]
          user_id: string
        }
        Update: {
          amount?: number
          completed_at?: string | null
          id?: string
          order_id?: string
          payout_account_encrypted?: string | null
          payout_account_last4?: string | null
          payout_holder_name?: string | null
          processed_at?: string | null
          reason?: string | null
          refund_reference?: string
          rejection_reason?: string | null
          requested_at?: string
          status?: Database["public"]["Enums"]["refund_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "refunds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_balances: {
        Row: {
          available_balance: number
          created_at: string
          currency: string
          gross_sales: number
          held_balance: number
          net_earnings: number
          reserved_balance: number
          seller_id: string
          updated_at: string
          withdrawal_reserved: number
        }
        ComputedFields: never
        Insert: {
          available_balance?: number
          created_at?: string
          currency?: string
          gross_sales?: number
          held_balance?: number
          net_earnings?: number
          reserved_balance?: number
          seller_id: string
          updated_at?: string
          withdrawal_reserved?: number
        }
        Update: {
          available_balance?: number
          created_at?: string
          currency?: string
          gross_sales?: number
          held_balance?: number
          net_earnings?: number
          reserved_balance?: number
          seller_id?: string
          updated_at?: string
          withdrawal_reserved?: number
        }
        Relationships: [
          {
            foreignKeyName: "seller_balances_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_earnings_ledger: {
        Row: {
          amount: number
          balance_after: number
          balance_before: number
          created_at: string
          currency: string
          direction: Database["public"]["Enums"]["wallet_tx_direction"]
          id: string
          metadata: NonNullable<Json>
          order_id: string | null
          order_item_id: string | null
          payment_id: string | null
          product_id: string | null
          reference_id: string
          refund_id: string | null
          reserved_after: number
          reserved_before: number
          seller_id: string
          type: Database["public"]["Enums"]["seller_earning_type"]
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          balance_before: number
          created_at?: string
          currency?: string
          direction: Database["public"]["Enums"]["wallet_tx_direction"]
          id?: string
          metadata?: NonNullable<Json>
          order_id?: string | null
          order_item_id?: string | null
          payment_id?: string | null
          product_id?: string | null
          reference_id: string
          refund_id?: string | null
          reserved_after: number
          reserved_before: number
          seller_id: string
          type: Database["public"]["Enums"]["seller_earning_type"]
        }
        Update: {
          amount?: number
          balance_after?: number
          balance_before?: number
          created_at?: string
          currency?: string
          direction?: Database["public"]["Enums"]["wallet_tx_direction"]
          id?: string
          metadata?: NonNullable<Json>
          order_id?: string | null
          order_item_id?: string | null
          payment_id?: string | null
          product_id?: string | null
          reference_id?: string
          refund_id?: string | null
          reserved_after?: number
          reserved_before?: number
          seller_id?: string
          type?: Database["public"]["Enums"]["seller_earning_type"]
        }
        Relationships: [
          {
            foreignKeyName: "seller_earnings_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_earnings_ledger_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_earnings_ledger_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_earnings_ledger_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_earnings_ledger_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "refunds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_earnings_ledger_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_fee_settings: {
        Row: {
          fee_bps: number | null
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          fee_bps?: number | null
          id?: boolean
          updated_at?: string
        }
        Update: {
          fee_bps?: number | null
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      seller_payout_policy: {
        Row: {
          cooldown_hours: number
          daily_limit: number
          id: boolean
          maximum_amount: number
          minimum_amount: number
          release_days: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cooldown_hours?: number
          daily_limit?: number
          id?: boolean
          maximum_amount?: number
          minimum_amount?: number
          release_days?: number
          updated_at?: string
        }
        Update: {
          cooldown_hours?: number
          daily_limit?: number
          id?: boolean
          maximum_amount?: number
          minimum_amount?: number
          release_days?: number
          updated_at?: string
        }
        Relationships: []
      }
      seller_payout_profile_audit: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          id: string
          new_bank_code: string | null
          new_last4: string | null
          old_bank_code: string | null
          old_last4: string | null
          seller_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          id?: string
          new_bank_code?: string | null
          new_last4?: string | null
          old_bank_code?: string | null
          old_last4?: string | null
          seller_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          id?: string
          new_bank_code?: string | null
          new_last4?: string | null
          old_bank_code?: string | null
          old_last4?: string | null
          seller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_payout_profile_audit_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_payout_profiles: {
        Row: {
          account_changed_at: string
          account_holder_name: string
          account_last4: string
          account_number_encrypted: string
          bank_code: string
          created_at: string
          seller_id: string
          updated_at: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          account_changed_at?: string
          account_holder_name: string
          account_last4: string
          account_number_encrypted: string
          bank_code: string
          created_at?: string
          seller_id: string
          updated_at?: string
          verification_status?: string
        }
        Update: {
          account_changed_at?: string
          account_holder_name?: string
          account_last4?: string
          account_number_encrypted?: string
          bank_code?: string
          created_at?: string
          seller_id?: string
          updated_at?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_payout_profiles_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wallet_transactions: {
        Row: {
          amount: number
          balance_after: number
          balance_before: number
          created_at: string
          description: string | null
          direction: Database["public"]["Enums"]["wallet_tx_direction"]
          id: string
          order_id: string | null
          payment_id: string | null
          reference_id: string
          type: Database["public"]["Enums"]["wallet_tx_type"]
          user_id: string
          wallet_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          balance_before: number
          created_at?: string
          description?: string | null
          direction: Database["public"]["Enums"]["wallet_tx_direction"]
          id?: string
          order_id?: string | null
          payment_id?: string | null
          reference_id: string
          type: Database["public"]["Enums"]["wallet_tx_type"]
          user_id: string
          wallet_id: string
        }
        Update: {
          amount?: number
          balance_after?: number
          balance_before?: number
          created_at?: string
          description?: string | null
          direction?: Database["public"]["Enums"]["wallet_tx_direction"]
          id?: string
          order_id?: string | null
          payment_id?: string | null
          reference_id?: string
          type?: Database["public"]["Enums"]["wallet_tx_type"]
          user_id?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      wallets: {
        Row: {
          balance: number
          created_at: string
          currency: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          created_at?: string
          currency?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          created_at?: string
          currency?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      withdrawal_requests: {
        Row: {
          account_last4: string
          amount: number
          approved_at: string | null
          bank_code: string
          completed_at: string | null
          created_at: string
          failure_reason: string | null
          fee: number
          id: string
          idempotency_key: string
          payout_channel: string | null
          processing_at: string | null
          provider_reference: string | null
          seller_id: string
          status: string
          transfer_note: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_last4: string
          amount: number
          approved_at?: string | null
          bank_code: string
          completed_at?: string | null
          created_at?: string
          failure_reason?: string | null
          fee?: number
          id?: string
          idempotency_key: string
          payout_channel?: string | null
          processing_at?: string | null
          provider_reference?: string | null
          seller_id: string
          status?: string
          transfer_note?: string | null
          updated_at?: string
        }
        Update: {
          account_last4?: string
          amount?: number
          approved_at?: string | null
          bank_code?: string
          completed_at?: string | null
          created_at?: string
          failure_reason?: string | null
          fee?: number
          id?: string
          idempotency_key?: string
          payout_channel?: string | null
          processing_at?: string | null
          provider_reference?: string | null
          seller_id?: string
          status?: string
          transfer_note?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "withdrawal_requests_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_attach_iris_reference: {
        Args: { _id: string; _reference: string }
        Returns: undefined
      }
      admin_claim_iris_payout: {
        Args: { _id: string }
        Returns: {
          account_last4: string
          amount: number
          approved_at: string | null
          bank_code: string
          completed_at: string | null
          created_at: string
          failure_reason: string | null
          fee: number
          id: string
          idempotency_key: string
          payout_channel: string | null
          processing_at: string | null
          provider_reference: string | null
          seller_id: string
          status: string
          transfer_note: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "withdrawal_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_close_order_dispute: { Args: { _id: string }; Returns: undefined }
      admin_payout_action: {
        Args: { _action: string; _id: string; _reference?: string }
        Returns: {
          account_last4: string
          amount: number
          approved_at: string | null
          bank_code: string
          completed_at: string | null
          created_at: string
          failure_reason: string | null
          fee: number
          id: string
          idempotency_key: string
          payout_channel: string | null
          processing_at: string | null
          provider_reference: string | null
          seller_id: string
          status: string
          transfer_note: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "withdrawal_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_reveal_payout_account: {
        Args: { _withdrawal: string }
        Returns: string
      }
      admin_reveal_refund_account: {
        Args: { _refund: string }
        Returns: string
      }
      admin_verify_payout_profile: {
        Args: { _seller: string; _status: string }
        Returns: undefined
      }
      complete_refund: {
        Args: { _refund_id: string }
        Returns: {
          amount: number
          completed_at: string | null
          id: string
          order_id: string
          payout_account_encrypted: string | null
          payout_account_last4: string | null
          payout_holder_name: string | null
          processed_at: string | null
          reason: string | null
          refund_reference: string
          rejection_reason: string | null
          requested_at: string
          status: Database["public"]["Enums"]["refund_status"]
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "refunds"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      confirm_order_completion: { Args: { _order: string }; Returns: string }
      ensure_user_setup: {
        Args: { _email?: string; _name?: string; _user_id: string }
        Returns: string
      }
      finalize_seller_withdrawal: {
        Args: { _channel: string; _id: string; _reference: string }
        Returns: {
          account_last4: string
          amount: number
          approved_at: string | null
          bank_code: string
          completed_at: string | null
          created_at: string
          failure_reason: string | null
          fee: number
          id: string
          idempotency_key: string
          payout_channel: string | null
          processing_at: string | null
          provider_reference: string | null
          seller_id: string
          status: string
          transfer_note: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "withdrawal_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      queue_matured_seller_payouts: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      record_seller_movement: {
        Args: {
          _amount: number
          _direction: Database["public"]["Enums"]["wallet_tx_direction"]
          _item: string
          _metadata?: Json
          _order: string
          _payment: string
          _product: string
          _reference: string
          _refund: string
          _seller: string
          _type: Database["public"]["Enums"]["seller_earning_type"]
        }
        Returns: undefined
      }
      release_all_matured_earnings: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      release_matured_earnings: { Args: { _seller: string }; Returns: number }
      request_seller_withdrawal: {
        Args: { _amount: number; _key: string; _seller: string }
        Returns: {
          account_last4: string
          amount: number
          approved_at: string | null
          bank_code: string
          completed_at: string | null
          created_at: string
          failure_reason: string | null
          fee: number
          id: string
          idempotency_key: string
          payout_channel: string | null
          processing_at: string | null
          provider_reference: string | null
          seller_id: string
          status: string
          transfer_note: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "withdrawal_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_seller_withdrawal: {
        Args: { _action: string; _id: string; _reason?: string }
        Returns: {
          account_last4: string
          amount: number
          approved_at: string | null
          bank_code: string
          completed_at: string | null
          created_at: string
          failure_reason: string | null
          fee: number
          id: string
          idempotency_key: string
          payout_channel: string | null
          processing_at: string | null
          provider_reference: string | null
          seller_id: string
          status: string
          transfer_note: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "withdrawal_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      send_chat_message: {
        Args: { _body: string; _caller: string; _conversation: string }
        Returns: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          read_at: string | null
          sender_id: string
        }
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      settle_midtrans_payment: {
        Args: {
          _gross_amount: number
          _notification_key: string
          _payload: Json
          _payment_type: string
          _reference: string
          _status: Database["public"]["Enums"]["payment_status"]
          _transaction_id: string
        }
        Returns: Json
      }
      wallet_credit: {
        Args: {
          _amount: number
          _description?: string
          _order_id?: string
          _payment_id?: string
          _reference: string
          _type: Database["public"]["Enums"]["wallet_tx_type"]
          _user_id: string
        }
        Returns: {
          amount: number
          balance_after: number
          balance_before: number
          created_at: string
          description: string | null
          direction: Database["public"]["Enums"]["wallet_tx_direction"]
          id: string
          order_id: string | null
          payment_id: string | null
          reference_id: string
          type: Database["public"]["Enums"]["wallet_tx_type"]
          user_id: string
          wallet_id: string
        }
        SetofOptions: {
          from: "*"
          to: "wallet_transactions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      wallet_pay_order: {
        Args: { _order_id: string; _user_id: string }
        Returns: {
          completed_at: string | null
          created_at: string
          id: string
          note: string | null
          order_number: string
          paid_at: string | null
          payment_method: Database["public"]["Enums"]["payment_provider"] | null
          service_fee: number
          status: Database["public"]["Enums"]["order_status"]
          total_amount: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      app_role: "admin" | "user"
      order_status: "PENDING" | "PAID" | "CANCELLED" | "REFUNDED" | "FAILED"
      payment_provider: "WALLET" | "MIDTRANS"
      payment_purpose: "ORDER" | "WALLET_TOPUP"
      payment_status:
        | "PENDING"
        | "PAID"
        | "FAILED"
        | "EXPIRED"
        | "CANCELLED"
        | "REFUNDED"
      product_type: "PHYSICAL" | "DIGITAL"
      refund_status:
        | "REQUESTED"
        | "APPROVED"
        | "REJECTED"
        | "PROCESSING"
        | "COMPLETED"
      seller_earning_type:
        | "SALE"
        | "PLATFORM_FEE"
        | "REFUND"
        | "ADJUSTMENT"
        | "RESERVATION"
        | "RELEASE"
        | "WITHDRAWAL_DEBIT"
      wallet_tx_direction: "CREDIT" | "DEBIT"
      wallet_tx_type: "TOPUP" | "PURCHASE" | "REFUND" | "ADJUSTMENT"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
      order_status: ["PENDING", "PAID", "CANCELLED", "REFUNDED", "FAILED"],
      payment_provider: ["WALLET", "MIDTRANS"],
      payment_purpose: ["ORDER", "WALLET_TOPUP"],
      payment_status: [
        "PENDING",
        "PAID",
        "FAILED",
        "EXPIRED",
        "CANCELLED",
        "REFUNDED",
      ],
      product_type: ["PHYSICAL", "DIGITAL"],
      refund_status: [
        "REQUESTED",
        "APPROVED",
        "REJECTED",
        "PROCESSING",
        "COMPLETED",
      ],
      seller_earning_type: [
        "SALE",
        "PLATFORM_FEE",
        "REFUND",
        "ADJUSTMENT",
        "RESERVATION",
        "RELEASE",
        "WITHDRAWAL_DEBIT",
      ],
      wallet_tx_direction: ["CREDIT", "DEBIT"],
      wallet_tx_type: ["TOPUP", "PURCHASE", "REFUND", "ADJUSTMENT"],
    },
  },
} as const
