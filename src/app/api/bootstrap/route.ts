import { NextResponse } from "next/server";
import { getBootstrapData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getBootstrapData();
    return NextResponse.json(data);
  } catch (err) {
    console.error("Bootstrap error:", err);
    return NextResponse.json(
      { error: "Gagal memuat data awal POS" },
      { status: 500 }
    );
  }
}
