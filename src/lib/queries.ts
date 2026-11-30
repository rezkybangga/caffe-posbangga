import { ensureDb, getDatabaseMode } from "./db";
import type {
  CafeSettings,
  CafeTable,
  Category,
  Floor,
  GiftCard,
  Member,
  Order,
  OrderItem,
  Payment,
  Product,
  Promo,
} from "./types";

export async function getSettings(): Promise<CafeSettings> {
  const db = await ensureDb();
  const res = await db.execute("SELECT key, value FROM settings");
  const map: Record<string, string> = {};
  for (const row of res.rows) {
    map[String(row.key)] = String(row.value);
  }
  const paperSize = map.receipt_paper_size;
  const template = map.receipt_template;

  return {
    cafe_name: map.cafe_name || "Kopi Nusantara POS",
    cafe_address: map.cafe_address || "Jl. Sudirman No. 88, Jakarta Selatan",
    cafe_phone: map.cafe_phone || "021-5550-8899",
    sidebar_title: map.sidebar_title || "Kopi Nusantara",
    sidebar_subtitle: map.sidebar_subtitle || "Odoo Cafe POS",
    cafe_logo: map.cafe_logo || "",
    receipt_paper_size:
      paperSize === "58mm" || paperSize === "a4" ? paperSize : "80mm",
    receipt_template:
      template === "modern" || template === "elegant" ? template : "classic",
    receipt_header: map.receipt_header || "",
    receipt_footer: map.receipt_footer || "Terima kasih telah berkunjung!",
    receipt_show_logo: map.receipt_show_logo !== "false",
    dine_in_tax_rate: Number(map.dine_in_tax_rate ?? 10),
    dine_in_service_rate: Number(map.dine_in_service_rate ?? 5),
    takeaway_tax_rate: Number(map.takeaway_tax_rate ?? 10),
    takeaway_service_rate: Number(map.takeaway_service_rate ?? 0),
    happy_hour_enabled: map.happy_hour_enabled === "true",
    happy_hour_discount: Number(map.happy_hour_discount ?? 15),
    happy_hour_start: map.happy_hour_start || "14:00",
    happy_hour_end: map.happy_hour_end || "17:00",
    loyalty_earn_per_rp: Number(map.loyalty_earn_per_rp ?? 10000),
    loyalty_point_value: Number(map.loyalty_point_value ?? 500),
  };
}

function mapOrderItem(r: Record<string, unknown>): OrderItem {
  return {
    id: String(r.id),
    order_id: String(r.order_id),
    product_id: String(r.product_id),
    product_name: String(r.product_name),
    station: (r.station === "kitchen" ? "kitchen" : "bar") as "bar" | "kitchen",
    qty: Number(r.qty),
    paid_qty: Number(r.paid_qty ?? 0),
    unit_price: Number(r.unit_price),
    notes: r.notes ? String(r.notes) : null,
    kds_status: String(r.kds_status) as OrderItem["kds_status"],
    created_at: String(r.created_at),
  };
}

function mapPayment(r: Record<string, unknown>): Payment {
  return {
    id: String(r.id),
    order_id: String(r.order_id),
    client_sync_id: r.client_sync_id ? String(r.client_sync_id) : null,
    amount: Number(r.amount),
    tip_amount: Number(r.tip_amount ?? 0),
    method: String(r.method) as Payment["method"],
    gift_card_code: r.gift_card_code ? String(r.gift_card_code) : null,
    split_label: r.split_label ? String(r.split_label) : null,
    cash_received: r.cash_received != null ? Number(r.cash_received) : null,
    change_amount: r.change_amount != null ? Number(r.change_amount) : null,
    created_at: String(r.created_at),
  };
}

export async function getOrdersWithRelations(whereClause = "1=1", args: (string | number)[] = []): Promise<Order[]> {
  const db = await ensureDb();
  const ordersRes = await db.execute({
    sql: `SELECT o.*, t.name as table_name, m.name as member_name
          FROM orders o
          LEFT JOIN cafe_tables t ON o.table_id = t.id
          LEFT JOIN members m ON o.member_id = m.id
          WHERE ${whereClause}
          ORDER BY o.created_at DESC`,
    args,
  });

  if (ordersRes.rows.length === 0) return [];

  const orderIds = ordersRes.rows.map((r) => String(r.id));
  const placeholders = orderIds.map(() => "?").join(",");

  const itemsRes = await db.execute({
    sql: `SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY created_at ASC`,
    args: orderIds,
  });

  const paymentsRes = await db.execute({
    sql: `SELECT * FROM payments WHERE order_id IN (${placeholders}) ORDER BY created_at ASC`,
    args: orderIds,
  });

  const itemsByOrder = new Map<string, OrderItem[]>();
  for (const r of itemsRes.rows) {
    const item = mapOrderItem(r as Record<string, unknown>);
    const list = itemsByOrder.get(item.order_id) || [];
    list.push(item);
    itemsByOrder.set(item.order_id, list);
  }

  const paymentsByOrder = new Map<string, Payment[]>();
  for (const r of paymentsRes.rows) {
    const p = mapPayment(r as Record<string, unknown>);
    const list = paymentsByOrder.get(p.order_id) || [];
    list.push(p);
    paymentsByOrder.set(p.order_id, list);
  }

  return ordersRes.rows.map((r) => ({
    id: String(r.id),
    order_number: String(r.order_number),
    client_sync_id: r.client_sync_id ? String(r.client_sync_id) : null,
    table_id: r.table_id ? String(r.table_id) : null,
    table_name: r.table_name ? String(r.table_name) : null,
    order_type: (r.order_type === "takeaway" ? "takeaway" : "dine_in") as "dine_in" | "takeaway",
    source: String(r.source) as Order["source"],
    status: String(r.status) as Order["status"],
    member_id: r.member_id ? String(r.member_id) : null,
    member_name: r.member_name ? String(r.member_name) : null,
    promo_code: r.promo_code ? String(r.promo_code) : null,
    happy_hour_applied: Number(r.happy_hour_applied) === 1,
    discount_amount: Number(r.discount_amount ?? 0),
    points_redeemed: Number(r.points_redeemed ?? 0),
    subtotal: Number(r.subtotal ?? 0),
    tax_rate: Number(r.tax_rate ?? 10),
    tax_amount: Number(r.tax_amount ?? 0),
    service_rate: Number(r.service_rate ?? 0),
    service_amount: Number(r.service_amount ?? 0),
    tip_amount: Number(r.tip_amount ?? 0),
    total: Number(r.total ?? 0),
    paid_amount: Number(r.paid_amount ?? 0),
    notes: r.notes ? String(r.notes) : null,
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
    items: itemsByOrder.get(String(r.id)) || [],
    payments: paymentsByOrder.get(String(r.id)) || [],
  }));
}

export async function getOrderById(orderId: string): Promise<Order | null> {
  const list = await getOrdersWithRelations("o.id = ?", [orderId]);
  return list[0] || null;
}

export async function recalculateOrderTotals(orderId: string): Promise<Order | null> {
  const db = await ensureDb();
  const orderRes = await db.execute({
    sql: "SELECT * FROM orders WHERE id = ? LIMIT 1",
    args: [orderId],
  });
  if (orderRes.rows.length === 0) return null;
  const ord = orderRes.rows[0];

  const itemsRes = await db.execute({
    sql: "SELECT * FROM order_items WHERE order_id = ?",
    args: [orderId],
  });
  const settings = await getSettings();

  let subtotal = 0;
  for (const row of itemsRes.rows) {
    subtotal += Number(row.qty) * Number(row.unit_price);
  }

  let discountAmount = 0;
  const happyHourApplied = Number(ord.happy_hour_applied) === 1;
  if (happyHourApplied) {
    discountAmount += Math.round((subtotal * settings.happy_hour_discount) / 100);
  }

  if (ord.promo_code) {
    const promoRes = await db.execute({
      sql: "SELECT * FROM promos WHERE code = ? AND active = 1 LIMIT 1",
      args: [String(ord.promo_code)],
    });
    if (promoRes.rows.length > 0) {
      const prm = promoRes.rows[0];
      if (subtotal >= Number(prm.min_order)) {
        if (String(prm.discount_type) === "percent") {
          discountAmount += Math.round((subtotal * Number(prm.discount_value)) / 100);
        } else {
          discountAmount += Number(prm.discount_value);
        }
      }
    }
  }

  const pointsRedeemed = Number(ord.points_redeemed ?? 0);
  if (pointsRedeemed > 0) {
    discountAmount += pointsRedeemed * settings.loyalty_point_value;
  }

  if (discountAmount > subtotal) discountAmount = subtotal;
  const netSubtotal = Math.max(0, subtotal - discountAmount);

  const isTakeaway = String(ord.order_type) === "takeaway";
  const taxRate = isTakeaway ? settings.takeaway_tax_rate : settings.dine_in_tax_rate;
  const serviceRate = isTakeaway ? settings.takeaway_service_rate : settings.dine_in_service_rate;

  const taxAmount = Math.round((netSubtotal * taxRate) / 100);
  const serviceAmount = Math.round((netSubtotal * serviceRate) / 100);
  const total = netSubtotal + taxAmount + serviceAmount;

  const payRes = await db.execute({
    sql: "SELECT COALESCE(SUM(amount), 0) as paid_sum, COALESCE(SUM(tip_amount), 0) as tip_sum FROM payments WHERE order_id = ?",
    args: [orderId],
  });
  const paidAmount = Number(payRes.rows[0]?.paid_sum ?? 0);
  const tipAmount = Number(payRes.rows[0]?.tip_sum ?? 0);

  const now = new Date().toISOString();
  await db.execute({
    sql: `UPDATE orders
          SET subtotal = ?, discount_amount = ?, tax_rate = ?, tax_amount = ?,
              service_rate = ?, service_amount = ?, tip_amount = ?, total = ?,
              paid_amount = ?, updated_at = ?
          WHERE id = ?`,
    args: [
      subtotal,
      discountAmount,
      taxRate,
      taxAmount,
      serviceRate,
      serviceAmount,
      tipAmount,
      total,
      paidAmount,
      now,
      orderId,
    ],
  });

  return getOrderById(orderId);
}

export async function getBootstrapData() {
  const db = await ensureDb();
  const [
    settings,
    floorsRes,
    tablesRes,
    catsRes,
    prodsRes,
    membersRes,
    promosRes,
    gcRes,
    openOrders,
  ] = await Promise.all([
    getSettings(),
    db.execute("SELECT * FROM floors ORDER BY sort_order ASC"),
    db.execute("SELECT * FROM cafe_tables ORDER BY name ASC"),
    db.execute("SELECT * FROM categories ORDER BY sort_order ASC"),
    db.execute("SELECT * FROM products ORDER BY name ASC"),
    db.execute("SELECT * FROM members ORDER BY name ASC"),
    db.execute("SELECT * FROM promos ORDER BY code ASC"),
    db.execute("SELECT * FROM gift_cards ORDER BY created_at DESC"),
    getOrdersWithRelations("o.status = 'open'"),
  ]);

  const openOrderByTable = new Map<string, Order>();
  for (const ord of openOrders) {
    if (ord.table_id) {
      openOrderByTable.set(ord.table_id, ord);
    }
  }

  const floors: Floor[] = floorsRes.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    sort_order: Number(r.sort_order),
  }));

  const tables: CafeTable[] = tablesRes.rows.map((r) => {
    const id = String(r.id);
    const activeOrder = openOrderByTable.get(id) || null;
    return {
      id,
      floor_id: String(r.floor_id),
      name: String(r.name),
      seats: Number(r.seats),
      shape: (String(r.shape) as CafeTable["shape"]) || "square",
      pos_x: Number(r.pos_x),
      pos_y: Number(r.pos_y),
      status: (String(r.status) as CafeTable["status"]) || "available",
      service_note: r.service_note ? String(r.service_note) : null,
      active_order: activeOrder,
    };
  });

  const categories: Category[] = catsRes.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    color: String(r.color),
    sort_order: Number(r.sort_order),
  }));

  const products: Product[] = prodsRes.rows.map((r) => ({
    id: String(r.id),
    category_id: String(r.category_id),
    name: String(r.name),
    description: r.description ? String(r.description) : null,
    price: Number(r.price),
    station: (r.station === "kitchen" ? "kitchen" : "bar") as "bar" | "kitchen",
    is_combo: Number(r.is_combo) === 1,
    combo_items: r.combo_items ? String(r.combo_items) : null,
    available: Number(r.available) === 1,
    modifiers: JSON.parse(String(r.modifiers || "[]")),
    image_emoji: String(r.image_emoji || "☕"),
  }));

  const members: Member[] = membersRes.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    phone: String(r.phone),
    points: Number(r.points),
    total_spent: Number(r.total_spent),
    tier: (String(r.tier) as Member["tier"]) || "Silver",
    created_at: String(r.created_at),
  }));

  const promos: Promo[] = promosRes.rows.map((r) => ({
    id: String(r.id),
    code: String(r.code),
    name: String(r.name),
    discount_type: (r.discount_type === "fixed" ? "fixed" : "percent") as Promo["discount_type"],
    discount_value: Number(r.discount_value),
    min_order: Number(r.min_order),
    active: Number(r.active) === 1,
  }));

  const giftCards: GiftCard[] = gcRes.rows.map((r) => ({
    id: String(r.id),
    code: String(r.code),
    balance: Number(r.balance),
    initial_balance: Number(r.initial_balance),
    active: Number(r.active) === 1,
    created_at: String(r.created_at),
  }));

  return {
    settings,
    floors,
    tables,
    categories,
    products,
    members,
    promos,
    giftCards,
    openOrders,
    dbMode: getDatabaseMode(),
  };
}
