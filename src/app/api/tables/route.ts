import { NextRequest, NextResponse } from "next/server";
import { ensureDb, uid } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { recalculateOrderTotals } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const body = await req.json();
  const db = await ensureDb();

  if (body.action === "create_floor") {
    const id = uid("flr");
    await db.execute({
      sql: "INSERT INTO floors (id, name, sort_order) VALUES (?, ?, ?)",
      args: [id, String(body.name || "Lantai Baru"), Number(body.sort_order ?? 3)],
    });
    return NextResponse.json({ id });
  }

  const id = uid("tbl");
  await db.execute({
    sql: `INSERT INTO cafe_tables (id, floor_id, name, seats, shape, pos_x, pos_y, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'available')`,
    args: [
      id,
      String(body.floor_id),
      String(body.name || "T-Baru"),
      Number(body.seats || 4),
      String(body.shape || "square"),
      Number(body.pos_x ?? 60),
      Number(body.pos_y ?? 60),
    ],
  });
  return NextResponse.json({ id });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const db = await ensureDb();
  const action = String(body.action || "");

  // Allow self-order guests to call waiter (needs_service) without admin auth
  if (action === "call_service") {
    const tableId = String(body.table_id);
    const note = String(body.service_note || "Pelanggan memanggil pelayan");
    await db.execute({
      sql: "UPDATE cafe_tables SET status = 'needs_service', service_note = ? WHERE id = ?",
      args: [note, tableId],
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "clear_service") {
    const tableId = String(body.table_id);
    const openOrder = await db.execute({
      sql: "SELECT id FROM orders WHERE table_id = ? AND status = 'open' LIMIT 1",
      args: [tableId],
    });
    const nextStatus = openOrder.rows.length > 0 ? "occupied" : "available";
    await db.execute({
      sql: "UPDATE cafe_tables SET status = ?, service_note = NULL WHERE id = ?",
      args: [nextStatus, tableId],
    });
    return NextResponse.json({ ok: true, status: nextStatus });
  }

  if (action === "simulate_status") {
    const tableId = String(body.table_id);
    const status = ["available", "occupied", "needs_service"].includes(body.status)
      ? String(body.status)
      : "available";
    const note =
      status === "needs_service" ? "Simulasi panggilan layanan" : null;
    await db.execute({
      sql: "UPDATE cafe_tables SET status = ?, service_note = ? WHERE id = ?",
      args: [status, note, tableId],
    });
    return NextResponse.json({ ok: true, status });
  }

  if (action === "batch_layout") {
    const user = await getSessionUser();
    if (!user || user.role !== "admin") {
      return NextResponse.json({ error: "Hanya admin yang dapat menyimpan denah permanen" }, { status: 403 });
    }
    const tables: Array<{
      id: string;
      pos_x: number;
      pos_y: number;
      seats: number;
      shape: string;
    }> = Array.isArray(body.tables) ? body.tables : [];

    const stmts = tables.map((t) => ({
      sql: `UPDATE cafe_tables SET pos_x = ?, pos_y = ?, seats = ?, shape = ? WHERE id = ?`,
      args: [
        Math.round(Number(t.pos_x)),
        Math.round(Number(t.pos_y)),
        Math.max(1, Math.min(12, Math.round(Number(t.seats)))),
        ["round", "square", "rect"].includes(t.shape) ? t.shape : "square",
        String(t.id),
      ],
    }));

    if (stmts.length > 0) {
      await db.batch(stmts, "write");
    }
    return NextResponse.json({ ok: true });
  }

  // Transfer or merge table order (Odoo Floor Management)
  if (action === "transfer" || action === "merge") {
    const fromTableId = String(body.from_table_id);
    const toTableId = String(body.to_table_id);
    if (!fromTableId || !toTableId || fromTableId === toTableId) {
      return NextResponse.json({ error: "Meja asal dan tujuan tidak valid" }, { status: 400 });
    }

    const fromOrderRes = await db.execute({
      sql: "SELECT id FROM orders WHERE table_id = ? AND status = 'open' LIMIT 1",
      args: [fromTableId],
    });
    if (fromOrderRes.rows.length === 0) {
      return NextResponse.json({ error: "Tidak ada pesanan aktif di meja asal" }, { status: 400 });
    }
    const fromOrderId = String(fromOrderRes.rows[0].id);

    const toOrderRes = await db.execute({
      sql: "SELECT id FROM orders WHERE table_id = ? AND status = 'open' LIMIT 1",
      args: [toTableId],
    });

    if (toOrderRes.rows.length === 0) {
      // Simple move to empty table
      await db.batch(
        [
          {
            sql: "UPDATE orders SET table_id = ?, updated_at = ? WHERE id = ?",
            args: [toTableId, new Date().toISOString(), fromOrderId],
          },
          {
            sql: "UPDATE cafe_tables SET status = 'available', service_note = NULL WHERE id = ?",
            args: [fromTableId],
          },
          {
            sql: "UPDATE cafe_tables SET status = 'occupied', service_note = NULL WHERE id = ?",
            args: [toTableId],
          },
        ],
        "write"
      );
      return NextResponse.json({ ok: true, targetOrderId: fromOrderId });
    } else {
      // Merge items from source order into destination order
      const toOrderId = String(toOrderRes.rows[0].id);
      await db.batch(
        [
          {
            sql: "UPDATE order_items SET order_id = ? WHERE order_id = ?",
            args: [toOrderId, fromOrderId],
          },
          {
            sql: "UPDATE payments SET order_id = ? WHERE order_id = ?",
            args: [toOrderId, fromOrderId],
          },
          {
            sql: "UPDATE orders SET status = 'cancelled', notes = 'Digabung ke meja lain', updated_at = ? WHERE id = ?",
            args: [new Date().toISOString(), fromOrderId],
          },
          {
            sql: "UPDATE cafe_tables SET status = 'available', service_note = NULL WHERE id = ?",
            args: [fromTableId],
          },
          {
            sql: "UPDATE cafe_tables SET status = 'occupied' WHERE id = ?",
            args: [toTableId],
          },
        ],
        "write"
      );
      await recalculateOrderTotals(toOrderId);
      return NextResponse.json({ ok: true, targetOrderId: toOrderId });
    }
  }

  // Update layout/details (admin)
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  await db.execute({
    sql: `UPDATE cafe_tables
          SET name = COALESCE(?, name),
              seats = COALESCE(?, seats),
              shape = COALESCE(?, shape),
              pos_x = COALESCE(?, pos_x),
              pos_y = COALESCE(?, pos_y),
              floor_id = COALESCE(?, floor_id)
          WHERE id = ?`,
    args: [
      body.name ?? null,
      body.seats ?? null,
      body.shape ?? null,
      body.pos_x ?? null,
      body.pos_y ?? null,
      body.floor_id ?? null,
      String(body.id),
    ],
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const db = await ensureDb();
  await db.execute({ sql: "DELETE FROM cafe_tables WHERE id = ?", args: [id] });
  return NextResponse.json({ ok: true });
}
