import { NextRequest, NextResponse } from "next/server";
import { ensureDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getSettings();
  return NextResponse.json({ settings });
}

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const body = await req.json();
  const db = await ensureDb();
  const allowedKeys = [
    "cafe_name",
    "cafe_address",
    "cafe_phone",
    "sidebar_title",
    "sidebar_subtitle",
    "cafe_logo",
    "receipt_paper_size",
    "receipt_template",
    "receipt_header",
    "receipt_footer",
    "receipt_show_logo",
    "dine_in_tax_rate",
    "dine_in_service_rate",
    "takeaway_tax_rate",
    "takeaway_service_rate",
    "happy_hour_enabled",
    "happy_hour_discount",
    "happy_hour_start",
    "happy_hour_end",
    "loyalty_earn_per_rp",
    "loyalty_point_value",
  ];

  if (typeof body.cafe_logo === "string" && body.cafe_logo.length > 400000) {
    return NextResponse.json(
      { error: "Ukuran gambar logo terlalu besar (maks 300KB)" },
      { status: 400 }
    );
  }

  const stmts = Object.entries(body)
    .filter(([k]) => allowedKeys.includes(k))
    .map(([k, v]) => ({
      sql: "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
      args: [k, String(v)],
    }));

  if (stmts.length > 0) {
    await db.batch(stmts, "write");
  }

  const settings = await getSettings();
  return NextResponse.json({ settings });
}
