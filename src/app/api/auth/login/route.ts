import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { ensureDb } from "@/lib/db";
import { COOKIE_NAME, createSessionToken } from "@/lib/auth";
import type { SessionUser } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = String(body.username || "").trim();
    const password = String(body.password || "");

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username dan password wajib diisi" },
        { status: 400 }
      );
    }

    const db = await ensureDb();
    const res = await db.execute({
      sql: "SELECT * FROM users WHERE username = ? LIMIT 1",
      args: [username],
    });

    if (res.rows.length === 0) {
      return NextResponse.json(
        { error: "Username atau password salah" },
        { status: 401 }
      );
    }

    const row = res.rows[0];
    const valid = await bcrypt.compare(password, String(row.password_hash));
    if (!valid) {
      return NextResponse.json(
        { error: "Username atau password salah" },
        { status: 401 }
      );
    }

    const user: SessionUser = {
      id: String(row.id),
      username: String(row.username),
      name: String(row.name),
      role: String(row.role) as SessionUser["role"],
    };

    const token = await createSessionToken(user);
    const response = NextResponse.json({ user });
    response.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Terjadi kesalahan server" }, { status: 500 });
  }
}
