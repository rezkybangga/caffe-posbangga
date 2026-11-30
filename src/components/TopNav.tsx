"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Coffee,
  LayoutGrid,
  MonitorPlay,
  ShieldCheck,
  QrCode,
  LogOut,
  Wifi,
  WifiOff,
  RefreshCw,
} from "lucide-react";
import type { SessionUser } from "@/lib/types";

interface TopNavProps {
  user: SessionUser;
  isOffline?: boolean;
  onToggleOfflineSim?: () => void;
  pendingSyncCount?: number;
  onSyncNow?: () => void;
  syncing?: boolean;
}

export default function TopNav({
  user,
  isOffline = false,
  onToggleOfflineSim,
  pendingSyncCount = 0,
  onSyncNow,
  syncing = false,
}: TopNavProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const navItems = [
    { href: "/pos", label: "Kasir & Meja", icon: LayoutGrid },
    { href: "/kds", label: "Display Bar/Dapur", icon: MonitorPlay },
    ...(user.role === "admin"
      ? [{ href: "/admin", label: "Dashboard Admin", icon: ShieldCheck }]
      : []),
    { href: "/order/tbl-1", label: "Demo QR Meja", icon: QrCode },
  ];

  return (
    <header className="no-print bg-[#714B67] text-white shadow-md sticky top-0 z-40">
      <div className="max-w-[1600px] mx-auto px-4 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-6">
          <Link href="/pos" className="flex items-center gap-2.5 font-bold text-base">
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center">
              <Coffee className="w-5 h-5 text-amber-300" />
            </div>
            <span className="hidden sm:inline">Kopi Nusantara POS</span>
          </Link>

          <nav className="flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition ${
                    active
                      ? "bg-white text-[#714B67] shadow-sm font-semibold"
                      : "text-purple-100 hover:bg-white/15"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden md:inline">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {onToggleOfflineSim && (
            <button
              type="button"
              onClick={onToggleOfflineSim}
              title="Klik untuk simulasi putus koneksi / mode offline"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition border ${
                isOffline
                  ? "bg-amber-500 text-gray-950 border-amber-300"
                  : "bg-emerald-500/20 text-emerald-100 border-emerald-400/40 hover:bg-emerald-500/30"
              }`}
            >
              {isOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              <span>{isOffline ? "Mode Offline" : "Online"}</span>
            </button>
          )}

          {pendingSyncCount > 0 && onSyncNow && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isOffline || syncing}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-400 text-gray-950 hover:bg-amber-300 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>Sync ({pendingSyncCount})</span>
            </button>
          )}

          <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-black/20 text-xs">
            <span className="font-semibold">{user.name}</span>
            <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-white/15">
              {user.role}
            </span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Keluar"
            className="p-2 rounded-lg hover:bg-white/15 text-purple-100 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
