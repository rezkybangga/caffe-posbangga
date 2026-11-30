import { NextRequest, NextResponse } from "next/server";
import { ensureDb, uid } from "@/lib/db";
import { getOrdersWithRelations, recalculateOrderTotals } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  if (status) {
    const orders = await getOrdersWithRelations("o.status = ?", [status]);
    return NextResponse.json({ orders });
  }
  const orders = await getOrdersWithRelations("1=1");
  return NextResponse.json({ orders });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const db = await ensureDb();
    const now = new Date().toISOString();

    const tableId: string | null = body.table_id ? String(body.table_id) : null;
    const orderType: "dine_in" | "takeaway" =
      body.order_type === "takeaway" ? "takeaway" : "dine_in";
    const source: "pos" | "self_order" =
      body.source === "self_order" ? "self_order" : "pos";
    const items: Array<{
      product_id: string;
      product_name: string;
      station?: string;
      qty: number;
      unit_price: number;
      notes?: string | null;
    }> = Array.isArray(body.items) ? body.items : [];

    if (items.length === 0) {
      return NextResponse.json({ error: "Pesanan tidak boleh kosong" }, { status: 400 });
    }

    let orderId: string | null = body.order_id ? String(body.order_id) : null;

    // If table_id is provided and no explicit order_id, reuse existing open order on that table
    if (!orderId && tableId) {
      const existing = await db.execute({
        sql: "SELECT id FROM orders WHERE table_id = ? AND status = 'open' LIMIT 1",
        args: [tableId],
      });
      if (existing.rows.length > 0) {
        orderId = String(existing.rows[0].id);
      }
    }

    if (!orderId) {
      orderId = uid("ord");
      const countRes = await db.execute("SELECT COUNT(*) as cnt FROM orders");
      const seq = Number(countRes.rows[0]?.cnt ?? 0) + 1;
      const orderNumber = `${source === "self_order" ? "QR" : "POS"}-${String(seq).padStart(4, "0")}`;

      await db.execute({
        sql: `INSERT INTO orders (
                id, order_number, table_id, order_type, source, status,
                member_id, promo_code, happy_hour_applied, points_redeemed,
                notes, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          orderId,
          orderNumber,
          tableId,
          orderType,
          source,
          body.member_id ? String(body.member_id) : null,
          body.promo_code ? String(body.promo_code) : null,
          body.happy_hour_applied ? 1 : 0,
          Number(body.points_redeemed ?? 0),
          body.notes ? String(body.notes) : null,
          now,
          now,
        ],
      });
    }

    // Insert items into order_items and automatically route to KDS (pending)
    const itemStmts = items.map((item) => ({
      sql: `INSERT INTO order_items (
              id, order_id, product_id, product_name, station, qty, paid_qty,
              unit_price, notes, kds_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 'pending', ?)`,
      args: [
        uid("oi"),
        orderId!,
        String(item.product_id),
        String(item.product_name),
        item.station === "kitchen" ? "kitchen" : "bar",
        Math.max(1, Number(item.qty || 1)),
        Number(item.unit_price),
        item.notes ? String(item.notes) : null,
        now,
      ],
    }));

    await db.batch(itemStmts, "write");

    if (tableId) {
      const nextStatus = source === "self_order" ? "needs_service" : "occupied";
      const serviceNote =
        source === "self_order" ? "Pesanan Self-Order QR baru masuk" : null;
      await db.execute({
        sql: "UPDATE cafe_tables SET status = ?, service_note = COALESCE(?, service_note) WHERE id = ?",
        args: [nextStatus, serviceNote, tableId],
      });
    }

    const updatedOrder = await recalculateOrderTotals(orderId);
    return NextResponse.json({ order: updatedOrder }, { status: 201 });
  } catch (err) {
    console.error("Create order error:", err);
    return NextResponse.json({ error: "Gagal menyimpan pesanan" }, { status: 500 });
  }
}
