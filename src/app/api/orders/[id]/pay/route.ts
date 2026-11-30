import { NextRequest, NextResponse } from "next/server";
import { ensureDb, uid } from "@/lib/db";
import { getOrderById, getSettings, recalculateOrderTotals } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const db = await ensureDb();

    const order = await getOrderById(id);
    if (!order) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan" }, { status: 404 });
    }
    if (order.status === "paid") {
      return NextResponse.json({ error: "Pesanan sudah lunas" }, { status: 400 });
    }

    const method = (["cash", "qris", "card", "gift_card"].includes(body.method)
      ? body.method
      : "cash") as "cash" | "qris" | "card" | "gift_card";
    const tipAmount = Math.max(0, Math.round(Number(body.tip_amount ?? 0)));
    const amountToPay = Math.max(0, Math.round(Number(body.amount ?? 0)));
    const splitLabel = body.split_label ? String(body.split_label) : "Full Payment";
    const now = new Date().toISOString();

    if (amountToPay <= 0 && order.total > 0) {
      return NextResponse.json({ error: "Nominal pembayaran tidak valid" }, { status: 400 });
    }

    // Handle Gift Card deduction if method === 'gift_card'
    let giftCardCode: string | null = null;
    if (method === "gift_card") {
      giftCardCode = String(body.gift_card_code || "").trim().toUpperCase();
      if (!giftCardCode) {
        return NextResponse.json({ error: "Kode Gift Card wajib diisi" }, { status: 400 });
      }
      const gcRes = await db.execute({
        sql: "SELECT * FROM gift_cards WHERE code = ? AND active = 1 LIMIT 1",
        args: [giftCardCode],
      });
      if (gcRes.rows.length === 0) {
        return NextResponse.json({ error: "Gift Card tidak ditemukan atau nonaktif" }, { status: 404 });
      }
      const balance = Number(gcRes.rows[0].balance);
      const totalRequired = amountToPay + tipAmount;
      if (balance < totalRequired) {
        return NextResponse.json(
          { error: `Saldo Gift Card tidak mencukupi (tersedia Rp ${balance.toLocaleString("id-ID")})` },
          { status: 400 }
        );
      }
      await db.execute({
        sql: "UPDATE gift_cards SET balance = balance - ? WHERE code = ?",
        args: [totalRequired, giftCardCode],
      });
    }

    // If split by items, increment paid_qty for specified items
    const itemSplits: Array<{ item_id: string; qty: number }> = Array.isArray(body.item_splits)
      ? body.item_splits
      : [];

    for (const sp of itemSplits) {
      const target = order.items.find((i) => i.id === sp.item_id);
      if (target) {
        const remainingQty = Math.max(0, target.qty - target.paid_qty);
        const payQty = Math.min(remainingQty, Math.max(0, Number(sp.qty)));
        if (payQty > 0) {
          await db.execute({
            sql: "UPDATE order_items SET paid_qty = paid_qty + ? WHERE id = ?",
            args: [payQty, sp.item_id],
          });
        }
      }
    }

    const cashReceived = body.cash_received != null ? Number(body.cash_received) : null;
    const changeAmount =
      cashReceived != null ? Math.max(0, cashReceived - (amountToPay + tipAmount)) : null;

    await db.execute({
      sql: `INSERT INTO payments (
              id, order_id, amount, tip_amount, method, gift_card_code,
              split_label, cash_received, change_amount, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        uid("pay"),
        id,
        amountToPay,
        tipAmount,
        method,
        giftCardCode,
        splitLabel,
        cashReceived,
        changeAmount,
        now,
      ],
    });

    const refreshed = await recalculateOrderTotals(id);
    if (!refreshed) {
      return NextResponse.json({ error: "Gagal memperbarui pesanan" }, { status: 500 });
    }

    const allItemsPaid =
      refreshed.items.length > 0 &&
      refreshed.items.every((item) => item.paid_qty >= item.qty);
    const isFullyPaid =
      body.mark_full === true ||
      allItemsPaid ||
      refreshed.paid_amount >= refreshed.total;

    if (isFullyPaid) {
      // Mark any unsplit items as fully paid
      await db.execute({
        sql: "UPDATE order_items SET paid_qty = qty WHERE order_id = ?",
        args: [id],
      });
      await db.execute({
        sql: "UPDATE orders SET status = 'paid', updated_at = ? WHERE id = ?",
        args: [now, id],
      });

      if (refreshed.table_id) {
        await db.execute({
          sql: "UPDATE cafe_tables SET status = 'available', service_note = NULL WHERE id = ?",
          args: [refreshed.table_id],
        });
      }

      // Loyalty points update for member
      if (refreshed.member_id) {
        const settings = await getSettings();
        const earnedPoints = Math.floor(
          refreshed.total / Math.max(1, settings.loyalty_earn_per_rp)
        );
        const netPointDelta = earnedPoints - refreshed.points_redeemed;

        const memRes = await db.execute({
          sql: "SELECT points, total_spent FROM members WHERE id = ? LIMIT 1",
          args: [refreshed.member_id],
        });
        if (memRes.rows.length > 0) {
          const curPoints = Number(memRes.rows[0].points);
          const nextPoints = Math.max(0, curPoints + netPointDelta);
          const nextSpent = Number(memRes.rows[0].total_spent) + refreshed.total;
          const nextTier =
            nextSpent >= 1000000 ? "Platinum" : nextSpent >= 400000 ? "Gold" : "Silver";
          await db.execute({
            sql: "UPDATE members SET points = ?, total_spent = ?, tier = ? WHERE id = ?",
            args: [nextPoints, nextSpent, nextTier, refreshed.member_id],
          });
        }
      }
    }

    const finalOrder = await getOrderById(id);
    return NextResponse.json({ order: finalOrder, settled: isFullyPaid });
  } catch (err) {
    console.error("Pay order error:", err);
    return NextResponse.json({ error: "Gagal memproses pembayaran" }, { status: 500 });
  }
}
