import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { ensureDb } from "./db";
import type { SessionUser } from "./types";

const COOKIE_NAME = "cafe_pos_session";

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET || "cafe-pos-odoo-secret-key-change-in-production-2026";
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    return {
      id: String(payload.id),
      username: String(payload.username),
      name: String(payload.name),
      role: payload.role as SessionUser["role"],
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const session = await verifySessionToken(token);
  if (!session) return null;

  try {
    const db = await ensureDb();
    const res = await db.execute({
      sql: "SELECT name, role, avatar FROM users WHERE id = ? LIMIT 1",
      args: [session.id],
    });
    if (res.rows.length > 0) {
      const row = res.rows[0];
      return {
        ...session,
        name: String(row.name),
        role: String(row.role) as SessionUser["role"],
        avatar: row.avatar ? String(row.avatar) : null,
      };
    }
  } catch {
    // fallback to token claims
  }
  return session;
}

export { COOKIE_NAME };
