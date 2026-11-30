import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getBootstrapData, getOrdersWithRelations } from "@/lib/queries";
import { ensureDb, getDatabaseMode } from "@/lib/db";
import AdminClient from "@/components/AdminClient";
import type { AdminTabId } from "@/components/SidebarNav";
import type { AppUser, UserRole } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "admin") {
    redirect("/pos");
  }

  const sp = await searchParams;
  const validTabs: AdminTabId[] = [
    "overview",
    "menu",
    "tables",
    "taxes",
    "loyalty",
    "users",
    "settings",
    "receipt",
  ];
  const initialTab: AdminTabId = validTabs.includes(sp.tab as AdminTabId)
    ? (sp.tab as AdminTabId)
    : "overview";

  const db = await ensureDb();
  const [bootstrap, paidOrders, openOrders, topProductsRes, paymentByMethodRes, usersRes] =
    await Promise.all([
      getBootstrapData(),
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
      db.execute(
        "SELECT id, username, name, role, phone, address, avatar, created_at FROM users ORDER BY created_at DESC"
      ),
    ]);

  const initialUsers: AppUser[] = usersRes.rows.map((r) => ({
    id: String(r.id),
    username: String(r.username),
    name: String(r.name),
    role: String(r.role) as UserRole,
    phone: r.phone ? String(r.phone) : null,
    address: r.address ? String(r.address) : null,
    avatar: r.avatar ? String(r.avatar) : null,
    created_at: String(r.created_at),
  }));

  const totalRevenue = paidOrders.reduce((acc, o) => acc + o.total, 0);
  const totalTips = paidOrders.reduce((acc, o) => acc + o.tip_amount, 0);
  const totalTax = paidOrders.reduce((acc, o) => acc + o.tax_amount, 0);
  const totalService = paidOrders.reduce((acc, o) => acc + o.service_amount, 0);
  const avgTicket = paidOrders.length > 0 ? Math.round(totalRevenue / paidOrders.length) : 0;

  return (
    <AdminClient
      user={user}
      initialTab={initialTab}
      initialBootstrap={bootstrap}
      initialUsers={initialUsers}
      initialAnalytics={{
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
      }}
    />
  );
}
