import { NextRequest, NextResponse } from "next/server";
import { ensureDb, uid } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const body = await req.json();
  if (typeof body.image_emoji === "string" && body.image_emoji.length > 500000) {
    return NextResponse.json(
      { error: "Ukuran gambar menu terlalu besar (maks 400KB)" },
      { status: 400 }
    );
  }
  const db = await ensureDb();
  const id = uid("prd");

  await db.execute({
    sql: `INSERT INTO products (id, category_id, name, description, price, station, is_combo, combo_items, available, modifiers, image_emoji)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      String(body.category_id),
      String(body.name),
      body.description ? String(body.description) : null,
      Number(body.price || 0),
      body.station === "kitchen" ? "kitchen" : "bar",
      body.is_combo ? 1 : 0,
      body.combo_items ? String(body.combo_items) : null,
      body.available === false ? 0 : 1,
      JSON.stringify(Array.isArray(body.modifiers) ? body.modifiers : []),
      String(body.image_emoji || "☕"),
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
  if (typeof body.image_emoji === "string" && body.image_emoji.length > 500000) {
    return NextResponse.json(
      { error: "Ukuran gambar menu terlalu besar (maks 400KB)" },
      { status: 400 }
    );
  }
  const db = await ensureDb();

  await db.execute({
    sql: `UPDATE products
          SET category_id = COALESCE(?, category_id),
              name = COALESCE(?, name),
              description = COALESCE(?, description),
              price = COALESCE(?, price),
              station = COALESCE(?, station),
              is_combo = COALESCE(?, is_combo),
              combo_items = COALESCE(?, combo_items),
              available = COALESCE(?, available),
              modifiers = COALESCE(?, modifiers),
              image_emoji = COALESCE(?, image_emoji)
          WHERE id = ?`,
    args: [
      body.category_id ?? null,
      body.name ?? null,
      body.description ?? null,
      body.price != null ? Number(body.price) : null,
      body.station ?? null,
      body.is_combo != null ? (body.is_combo ? 1 : 0) : null,
      body.combo_items ?? null,
      body.available != null ? (body.available ? 1 : 0) : null,
      body.modifiers ? JSON.stringify(body.modifiers) : null,
      body.image_emoji ?? null,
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
  await db.execute({ sql: "DELETE FROM products WHERE id = ?", args: [id] });
  return NextResponse.json({ ok: true });
}
