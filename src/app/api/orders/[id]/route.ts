import { NextRequest, NextResponse } from "next/server";
import { ensureDb } from "@/lib/db";
import { getOrderById, recalculateOrderTotals } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const order = await getOrderById(id);
  if (!order) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
  }
  return NextResponse.json({ order });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json();
  const db = await ensureDb();

  if (body.action === "update_item_qty") {
    const itemId = String(body.item_id);
    const qty = Number(body.qty);
    if (qty <= 0) {
      await db.execute({
        sql: "DELETE FROM order_items WHERE id = ? AND order_id = ? AND paid_qty = 0",
        args: [itemId, id],
      });
    } else {
      await db.execute({
        sql: "UPDATE order_items SET qty = ? WHERE id = ? AND order_id = ?",
        args: [qty, itemId, id],
      });
    }
    const order = await recalculateOrderTotals(id);
    return NextResponse.json({ order });
  }

  if (body.action === "update_item_notes") {
    await db.execute({
      sql: "UPDATE order_items SET notes = ? WHERE id = ? AND order_id = ?",
      args: [body.notes ? String(body.notes) : null, String(body.item_id), id],
    });
    const order = await getOrderById(id);
    return NextResponse.json({ order });
  }

  // Update order-level metadata (order_type, member_id, promo_code, happy_hour_applied, points_redeemed)
  const fields: string[] = [];
  const args: (string | number | null)[] = [];

  if (body.order_type !== undefined) {
    fields.push("order_type = ?");
    args.push(body.order_type === "takeaway" ? "takeaway" : "dine_in");
  }
  if (body.member_id !== undefined) {
    fields.push("member_id = ?");
    args.push(body.member_id ? String(body.member_id) : null);
  }
  if (body.promo_code !== undefined) {
    fields.push("promo_code = ?");
    args.push(body.promo_code ? String(body.promo_code).toUpperCase() : null);
  }
  if (body.happy_hour_applied !== undefined) {
    fields.push("happy_hour_applied = ?");
    args.push(body.happy_hour_applied ? 1 : 0);
  }
  if (body.points_redeemed !== undefined) {
    fields.push("points_redeemed = ?");
    args.push(Math.max(0, Number(body.points_redeemed)));
  }

  if (fields.length > 0) {
    fields.push("updated_at = ?");
    args.push(new Date().toISOString());
    args.push(id);
    await db.execute({
      sql: `UPDATE orders SET ${fields.join(", ")} WHERE id = ?`,
      args,
    });
  }

  const order = await recalculateOrderTotals(id);
  return NextResponse.json({ order });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await ensureDb();
  const order = await getOrderById(id);
  if (!order) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
  }

  await db.execute({
    sql: "UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ?",
    args: [new Date().toISOString(), id],
  });

  if (order.table_id) {
    await db.execute({
      sql: "UPDATE cafe_tables SET status = 'available', service_note = NULL WHERE id = ?",
      args: [order.table_id],
    });
  }

  return NextResponse.json({ ok: true });
}
