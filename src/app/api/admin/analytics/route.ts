import { NextResponse } from "next/server";
import { ensureDb, getDatabaseMode } from "@/lib/db";
import { getOrdersWithRelations } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await ensureDb();

  const [paidOrders, openOrders, topProductsRes, paymentByMethodRes] =
    await Promise.all([
      getOrdersWithRelations("o.status = 'paid'"),
      getOrdersWithRelations("o.status = 'open'"),
      db.execute(`
        SELECT oi.product_name, oi.station, SUM(oi.qty) as total_qty, SUM(oi.qty * oi.unit_price) as total_rev
        FROM order_items oi
        JOIN orders o ON oi.order_id = o.id
        WHERE o.status = 'paid'
        GROUP BY oi.product_name, oi.station
        ORDER BY total_qty DESC
        LIMIT 8
      `),
      db.execute(`
        SELECT method, COUNT(*) as count, COALESCE(SUM(amount + tip_amount), 0) as total
        FROM payments
        GROUP BY method
      `),
    ]);

  const totalRevenue = paidOrders.reduce((acc, o) => acc + o.total, 0);
  const totalTips = paidOrders.reduce((acc, o) => acc + o.tip_amount, 0);
  const totalTax = paidOrders.reduce((acc, o) => acc + o.tax_amount, 0);
  const totalService = paidOrders.reduce((acc, o) => acc + o.service_amount, 0);
  const avgTicket = paidOrders.length > 0 ? Math.round(totalRevenue / paidOrders.length) : 0;

  return NextResponse.json({
    kpis: {
      totalRevenue,
      totalOrders: paidOrders.length,
      openOrdersCount: openOrders.length,
      avgTicket,
      totalTips,
      totalTax,
      totalService,
    },
    topProducts: topProductsRes.rows.map((r) => ({
      product_name: String(r.product_name),
      station: String(r.station),
      total_qty: Number(r.total_qty),
      total_rev: Number(r.total_rev),
    })),
    paymentByMethod: paymentByMethodRes.rows.map((r) => ({
      method: String(r.method),
      count: Number(r.count),
      total: Number(r.total),
    })),
    recentOrders: paidOrders.slice(0, 30),
    dbMode: getDatabaseMode(),
  });
}
