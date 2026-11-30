import { NextRequest, NextResponse } from "next/server";
import { ensureDb, uid } from "@/lib/db";
import type { OfflineQueuedOrder } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const queue: OfflineQueuedOrder[] = Array.isArray(body.orders) ? body.orders : [];
    const db = await ensureDb();

    const syncedIds: string[] = [];

    for (const q of queue) {
      if (!q.client_sync_id) continue;

      // Idempotency check: skip if already synced
      const existing = await db.execute({
        sql: "SELECT id FROM orders WHERE client_sync_id = ? LIMIT 1",
        args: [q.client_sync_id],
      });
      if (existing.rows.length > 0) {
        syncedIds.push(q.client_sync_id);
        continue;
      }

      const orderId = uid("ord");
      const now = new Date().toISOString();

      await db.execute({
        sql: `INSERT INTO orders (
                id, order_number, client_sync_id, table_id, order_type, source, status,
                member_id, promo_code, happy_hour_applied, discount_amount, points_redeemed,
                subtotal, tax_rate, tax_amount, service_rate, service_amount,
                tip_amount, total, paid_amount, notes, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, 'offline_sync', 'paid', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          orderId,
          q.order_number,
          q.client_sync_id,
          q.table_id,
          q.order_type,
          q.member_id,
          q.promo_code,
          q.happy_hour_applied ? 1 : 0,
          q.discount_amount,
          q.points_redeemed,
          q.subtotal,
          q.tax_rate,
          q.tax_amount,
          q.service_rate,
          q.service_amount,
          q.payment.tip_amount,
          q.total,
          q.payment.amount,
          q.notes,
          q.created_at || now,
          now,
        ],
      });

      const itemStmts = q.items.map((item) => ({
        sql: `INSERT INTO order_items (
                id, order_id, product_id, product_name, station, qty, paid_qty,
                unit_price, notes, kds_status, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'served', ?)`,
        args: [
          uid("oi"),
          orderId,
          item.product_id,
          item.product_name,
          item.station,
          item.qty,
          item.qty,
          item.unit_price,
          item.notes,
          q.created_at || now,
        ],
      }));

      if (itemStmts.length > 0) {
        await db.batch(itemStmts, "write");
      }

      await db.execute({
        sql: `INSERT INTO payments (
                id, order_id, client_sync_id, amount, tip_amount, method,
                gift_card_code, split_label, cash_received, change_amount, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          uid("pay"),
          orderId,
          q.client_sync_id,
          q.payment.amount,
          q.payment.tip_amount,
          q.payment.method,
          q.payment.gift_card_code ?? null,
          q.payment.split_label ?? "Offline Sync",
          q.payment.cash_received ?? null,
          q.payment.change_amount ?? null,
          q.created_at || now,
        ],
      });

      syncedIds.push(q.client_sync_id);
    }

    return NextResponse.json({ syncedIds, count: syncedIds.length });
  } catch (err) {
    console.error("Offline sync error:", err);
    return NextResponse.json({ error: "Gagal sinkronisasi transaksi offline" }, { status: 500 });
  }
}
