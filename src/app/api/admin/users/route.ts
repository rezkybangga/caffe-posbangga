import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { ensureDb, uid } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import type { UserRole } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_ROLES: UserRole[] = ["admin", "cashier", "barista", "kitchen"];

export async function GET() {
  const session = await getSessionUser();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const db = await ensureDb();
  const res = await db.execute(
    "SELECT id, username, name, role, phone, address, avatar, created_at FROM users ORDER BY created_at DESC"
  );

  const users = res.rows.map((r) => ({
    id: String(r.id),
    username: String(r.username),
    name: String(r.name),
    role: String(r.role) as UserRole,
    phone: r.phone ? String(r.phone) : null,
    address: r.address ? String(r.address) : null,
    avatar: r.avatar ? String(r.avatar) : null,
    created_at: String(r.created_at),
  }));

  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const session = await getSessionUser();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const body = await req.json();
  const username = String(body.username || "").trim();
  const password = String(body.password || "");
  const name = String(body.name || "").trim();
  const phone = String(body.phone || "").trim();
  const address = String(body.address || "").trim();
  const avatar = typeof body.avatar === "string" ? body.avatar : "";
  const role: UserRole = VALID_ROLES.includes(body.role)
    ? body.role
    : "cashier";

  if (avatar.length > 400000) {
    return NextResponse.json(
      { error: "Ukuran foto profil terlalu besar (maks 300KB)" },
      { status: 400 }
    );
  }

  if (!username || !password || !name) {
    return NextResponse.json(
      { error: "Username, password, dan nama lengkap wajib diisi" },
      { status: 400 }
    );
  }

  if (password.length < 4) {
    return NextResponse.json(
      { error: "Password minimal 4 karakter" },
      { status: 400 }
    );
  }

  const db = await ensureDb();
  const existing = await db.execute({
    sql: "SELECT id FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1",
    args: [username],
  });
  if (existing.rows.length > 0) {
    return NextResponse.json(
      { error: `Username "${username}" sudah digunakan` },
      { status: 400 }
    );
  }

  const id = uid("usr");
  const passwordHash = await bcrypt.hash(password, 10);
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO users (id, username, name, role, phone, address, avatar, password_hash, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      username,
      name,
      role,
      phone || null,
      address || null,
      avatar || null,
      passwordHash,
      now,
    ],
  });

  return NextResponse.json({ id }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const session = await getSessionUser();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const body = await req.json();
  const id = String(body.id || "");
  if (!id) {
    return NextResponse.json({ error: "ID user tidak valid" }, { status: 400 });
  }

  const name = body.name != null ? String(body.name).trim() : null;
  const phone = body.phone != null ? String(body.phone).trim() : null;
  const address = body.address != null ? String(body.address).trim() : null;
  const avatar = body.avatar !== undefined ? (body.avatar ? String(body.avatar) : null) : undefined;
  const role = VALID_ROLES.includes(body.role) ? body.role : null;
  const password = body.password ? String(body.password) : "";

  if (avatar && avatar.length > 400000) {
    return NextResponse.json(
      { error: "Ukuran foto profil terlalu besar (maks 300KB)" },
      { status: 400 }
    );
  }

  const db = await ensureDb();
  if (password) {
    if (password.length < 4) {
      return NextResponse.json(
        { error: "Password minimal 4 karakter" },
        { status: 400 }
      );
    }
    const hash = await bcrypt.hash(password, 10);
    await db.execute({
      sql: `UPDATE users
            SET name = COALESCE(?, name),
                role = COALESCE(?, role),
                phone = ?,
                address = ?,
                avatar = COALESCE(?, avatar),
                password_hash = ?
            WHERE id = ?`,
      args: [name, role, phone || null, address || null, avatar === undefined ? null : avatar, hash, id],
    });
  } else {
    await db.execute({
      sql: `UPDATE users
            SET name = COALESCE(?, name),
                role = COALESCE(?, role),
                phone = ?,
                address = ?,
                avatar = ${avatar === undefined ? "avatar" : "?"}
            WHERE id = ?`,
      args:
        avatar === undefined
          ? [name, role, phone || null, address || null, id]
          : [name, role, phone || null, address || null, avatar, id],
    });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const session = await getSessionUser();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  if (id === session.id) {
    return NextResponse.json(
      { error: "Tidak dapat menghapus akun yang sedang login" },
      { status: 400 }
    );
  }

  const db = await ensureDb();
  const targetRes = await db.execute({
    sql: "SELECT role FROM users WHERE id = ? LIMIT 1",
    args: [id],
  });
  if (targetRes.rows.length > 0 && String(targetRes.rows[0].role) === "admin") {
    const adminCnt = await db.execute(
      "SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'"
    );
    if (Number(adminCnt.rows[0]?.cnt ?? 0) <= 1) {
      return NextResponse.json(
        { error: "Minimal harus ada 1 akun Admin aktif" },
        { status: 400 }
      );
    }
  }

  await db.execute({ sql: "DELETE FROM users WHERE id = ?", args: [id] });
  return NextResponse.json({ ok: true });
}
