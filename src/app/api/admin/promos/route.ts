import { NextRequest, NextResponse } from "next/server";
import { ensureDb, uid } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const db = await ensureDb();
  const type = String(body.type || "promo");

  if (type === "member") {
    const id = uid("mem");
    await db.execute({
      sql: `INSERT INTO members (id, name, phone, points, total_spent, tier, created_at)
            VALUES (?, ?, ?, ?, 0, 'Silver', ?)`,
      args: [
        id,
        String(body.name),
        String(body.phone),
        Number(body.points ?? 10),
        new Date().toISOString(),
      ],
    });
    return NextResponse.json({ id }, { status: 201 });
  }

  if (user.role !== "admin") {
    return NextResponse.json({ error: "Hanya admin yang bisa mengelola promo & gift card" }, { status: 403 });
  }

  if (type === "gift_card") {
    const id = uid("gc");
    const balance = Number(body.balance || 100000);
    await db.execute({
      sql: `INSERT INTO gift_cards (id, code, balance, initial_balance, active, created_at)
            VALUES (?, ?, ?, ?, 1, ?)`,
      args: [
        id,
        String(body.code).trim().toUpperCase(),
        balance,
        balance,
        new Date().toISOString(),
      ],
    });
    return NextResponse.json({ id }, { status: 201 });
  }

  const id = uid("prm");
  await db.execute({
    sql: `INSERT INTO promos (id, code, name, discount_type, discount_value, min_order, active)
          VALUES (?, ?, ?, ?, ?, ?, 1)`,
    args: [
      id,
      String(body.code).trim().toUpperCase(),
      String(body.name),
      body.discount_type === "fixed" ? "fixed" : "percent",
      Number(body.discount_value || 10),
      Number(body.min_order || 0),
    ],
  });
  return NextResponse.json({ id }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const body = await req.json();
  const db = await ensureDb();

  if (body.type === "gift_card") {
    await db.execute({
      sql: "UPDATE gift_cards SET balance = COALESCE(?, balance), active = COALESCE(?, active) WHERE id = ?",
      args: [
        body.balance != null ? Number(body.balance) : null,
        body.active != null ? (body.active ? 1 : 0) : null,
        String(body.id),
      ],
    });
    return NextResponse.json({ ok: true });
  }

  await db.execute({
    sql: "UPDATE promos SET active = ? WHERE id = ?",
    args: [body.active ? 1 : 0, String(body.id)],
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "promo";
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const db = await ensureDb();
  if (type === "gift_card") {
    await db.execute({ sql: "DELETE FROM gift_cards WHERE id = ?", args: [id] });
  } else if (type === "member") {
    await db.execute({ sql: "DELETE FROM members WHERE id = ?", args: [id] });
  } else {
    await db.execute({ sql: "DELETE FROM promos WHERE id = ?", args: [id] });
  }
  return NextResponse.json({ ok: true });
}
