import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "Kopi Nusantara POS — Odoo-Style Cafe System",
  description:
    "Sistem Kasir Kafe Fullstack Next.js mirip Odoo POS Restaurant dengan Denah Meja, Self-Order QR, Bar & Kitchen Display, Split Bill, Loyalitas, dan Mode Offline.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
