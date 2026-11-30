export type UserRole = "admin" | "cashier" | "barista" | "kitchen";

export interface SessionUser {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  avatar?: string | null;
}

export interface AppUser {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  phone: string | null;
  address: string | null;
  avatar?: string | null;
  created_at: string;
}

export interface CafeSettings {
  cafe_name: string;
  cafe_address: string;
  cafe_phone: string;
  sidebar_title: string;
  sidebar_subtitle: string;
  cafe_logo: string;
  receipt_paper_size: "58mm" | "80mm" | "a4";
  receipt_template: "classic" | "modern" | "elegant";
  receipt_header: string;
  receipt_footer: string;
  receipt_show_logo: boolean;
  dine_in_tax_rate: number;
  dine_in_service_rate: number;
  takeaway_tax_rate: number;
  takeaway_service_rate: number;
  happy_hour_enabled: boolean;
  happy_hour_discount: number;
  happy_hour_start: string;
  happy_hour_end: string;
  loyalty_earn_per_rp: number;
  loyalty_point_value: number;
}

export interface Floor {
  id: string;
  name: string;
  sort_order: number;
}

export type TableStatus = "available" | "occupied" | "needs_service";

export interface CafeTable {
  id: string;
  floor_id: string;
  name: string;
  seats: number;
  shape: "square" | "round" | "rect";
  pos_x: number;
  pos_y: number;
  status: TableStatus;
  service_note: string | null;
  active_order?: Order | null;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  sort_order: number;
}

export interface Product {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  price: number;
  station: "bar" | "kitchen";
  is_combo: boolean;
  combo_items: string | null;
  available: boolean;
  modifiers: string[];
  image_emoji: string;
}

export interface Member {
  id: string;
  name: string;
  phone: string;
  points: number;
  total_spent: number;
  tier: "Silver" | "Gold" | "Platinum";
  created_at: string;
}

export interface Promo {
  id: string;
  code: string;
  name: string;
  discount_type: "percent" | "fixed";
  discount_value: number;
  min_order: number;
  active: boolean;
}

export interface GiftCard {
  id: string;
  code: string;
  balance: number;
  initial_balance: number;
  active: boolean;
  created_at: string;
}

export type KdsStatus = "draft" | "pending" | "preparing" | "ready" | "served";

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  station: "bar" | "kitchen";
  qty: number;
  paid_qty: number;
  unit_price: number;
  notes: string | null;
  kds_status: KdsStatus;
  created_at: string;
}

export interface Payment {
  id: string;
  order_id: string;
  client_sync_id?: string | null;
  amount: number;
  tip_amount: number;
  method: "cash" | "qris" | "card" | "gift_card";
  gift_card_code?: string | null;
  split_label?: string | null;
  cash_received?: number | null;
  change_amount?: number | null;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  client_sync_id?: string | null;
  table_id: string | null;
  table_name?: string | null;
  order_type: "dine_in" | "takeaway";
  source: "pos" | "self_order" | "offline_sync";
  status: "open" | "paid" | "cancelled";
  member_id: string | null;
  member_name?: string | null;
  promo_code: string | null;
  happy_hour_applied: boolean;
  discount_amount: number;
  points_redeemed: number;
  subtotal: number;
  tax_rate: number;
  tax_amount: number;
  service_rate: number;
  service_amount: number;
  tip_amount: number;
  total: number;
  paid_amount: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
  payments: Payment[];
}

export interface OfflineQueuedOrder {
  client_sync_id: string;
  order_number: string;
  table_id: string | null;
  table_name: string | null;
  order_type: "dine_in" | "takeaway";
  member_id: string | null;
  promo_code: string | null;
  happy_hour_applied: boolean;
  discount_amount: number;
  points_redeemed: number;
  subtotal: number;
  tax_rate: number;
  tax_amount: number;
  service_rate: number;
  service_amount: number;
  tip_amount: number;
  total: number;
  notes: string | null;
  items: Array<{
    product_id: string;
    product_name: string;
    station: "bar" | "kitchen";
    qty: number;
    unit_price: number;
    notes: string | null;
  }>;
  payment: {
    amount: number;
    tip_amount: number;
    method: "cash" | "qris" | "card" | "gift_card";
    gift_card_code?: string | null;
    cash_received?: number | null;
    change_amount?: number | null;
    split_label?: string | null;
  };
  created_at: string;
}
