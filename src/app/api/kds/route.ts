import { NextRequest, NextResponse } from "next/server";
import { ensureDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const station = searchParams.get("station"); // 'bar' | 'kitchen' | null (all)

  const db = await ensureDb();
  const stationClause =
    station === "bar" || station === "kitchen" ? "AND oi.station = ?" : "";
  const args = station === "bar" || station === "kitchen" ? [station] : [];

  const res = await db.execute({
    sql: `SELECT oi.*, o.order_number, o.order_type, o.source, o.table_id, t.name as table_name
          FROM order_items oi
          JOIN orders o ON oi.order_id = o.id
          LEFT JOIN cafe_tables t ON o.table_id = t.id
          WHERE o.status != 'cancelled'
            AND oi.kds_status IN ('pending', 'preparing', 'ready')
            ${stationClause}
          ORDER BY oi.created_at ASC`,
    args,
  });

  const tickets = res.rows.map((r) => ({
    id: String(r.id),
    order_id: String(r.order_id),
    order_number: String(r.order_number),
    order_type: String(r.order_type),
    source: String(r.source),
    table_name: r.table_name ? String(r.table_name) : null,
    product_id: String(r.product_id),
    product_name: String(r.product_name),
    station: String(r.station),
    qty: Number(r.qty),
    notes: r.notes ? String(r.notes) : null,
    kds_status: String(r.kds_status),
    created_at: String(r.created_at),
  }));

  return NextResponse.json({ tickets });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const itemId = String(body.item_id || "");
  const nextStatus = String(body.kds_status || "");

  if (!["pending", "preparing", "ready", "served"].includes(nextStatus)) {
    return NextResponse.json({ error: "Status KDS tidak valid" }, { status: 400 });
  }

  const db = await ensureDb();
  await db.execute({
    sql: "UPDATE order_items SET kds_status = ? WHERE id = ?",
    args: [nextStatus, itemId],
  });

  return NextResponse.json({ ok: true });
}
