import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const target = searchParams.get("url") || "https://example.com";

  try {
    const svg = await QRCode.toString(target, {
      type: "svg",
      margin: 1,
      width: 240,
      color: {
        dark: "#1F2937",
        light: "#FFFFFF",
      },
    });
    return new NextResponse(svg, {
      headers: {
        "Content-Type": "image/svg+xml",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "QR generation failed" }, { status: 500 });
  }
}
