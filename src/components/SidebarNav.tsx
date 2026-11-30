"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Gift,
  LayoutGrid,
  LogOut,
  Menu,
  MonitorPlay,
  Percent,
  QrCode,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  UserCog,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type { SessionUser } from "@/lib/types";

export type AdminTabId =
  | "overview"
  | "menu"
  | "tables"
  | "taxes"
  | "loyalty"
  | "users"
  | "settings"
  | "receipt";

export interface SidebarBranding {
  title?: string;
  subtitle?: string;
  logo?: string;
}

interface SidebarNavProps {
  user: SessionUser;
  branding?: SidebarBranding;
  activeAdminTab?: AdminTabId;
  onSelectAdminTab?: (tab: AdminTabId) => void;
  isOffline?: boolean;
  onToggleOfflineSim?: () => void;
  pendingSyncCount?: number;
  onSyncNow?: () => void;
  syncing?: boolean;
}

const ADMIN_SUBMENUS: Array<{
  id: AdminTabId;
  label: string;
  icon: typeof BarChart3;
}> = [
  { id: "overview", label: "Laporan & Transaksi", icon: BarChart3 },
  { id: "menu", label: "Menu & Kombo", icon: Coffee },
  { id: "tables", label: "Denah Meja & QR", icon: LayoutGrid },
  { id: "taxes", label: "Pajak & Happy Hour", icon: Percent },
  { id: "loyalty", label: "Promo, Member & Gift", icon: Gift },
  { id: "users", label: "Manajemen User", icon: UserCog },
  { id: "settings", label: "Nama & Logo Kafe", icon: Settings },
  { id: "receipt", label: "Pengaturan Struk", icon: Receipt },
];

export default function SidebarNav({
  user,
  branding,
  activeAdminTab,
  onSelectAdminTab,
  isOffline = false,
  onToggleOfflineSim,
  pendingSyncCount = 0,
  onSyncNow,
  syncing = false,
}: SidebarNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [brand, setBrand] = useState({
    title: branding?.title || "Kopi Nusantara",
    subtitle: branding?.subtitle || "Odoo Cafe POS",
    logo: branding?.logo || "",
  });

  useEffect(() => {
    setBrand({
      title: branding?.title || "Kopi Nusantara",
      subtitle: branding?.subtitle || "Odoo Cafe POS",
      logo: branding?.logo || "",
    });
  }, [branding?.title, branding?.subtitle, branding?.logo]);

  useEffect(() => {
    function handleBrandingEvent(e: Event) {
      const detail = (e as CustomEvent).detail as {
        sidebar_title?: string;
        sidebar_subtitle?: string;
        cafe_logo?: string;
      };
      if (detail) {
        setBrand({
          title: detail.sidebar_title || "Kopi Nusantara",
          subtitle: detail.sidebar_subtitle || "Odoo Cafe POS",
          logo: detail.cafe_logo || "",
        });
      }
    }
    window.addEventListener("cafe-branding-updated", handleBrandingEvent);
    return () =>
      window.removeEventListener("cafe-branding-updated", handleBrandingEvent);
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const mainItems = [
    { href: "/pos", label: "Kasir & Meja", icon: LayoutGrid },
    { href: "/kds", label: "Display Bar/Dapur", icon: MonitorPlay },
    { href: "/order/tbl-1", label: "Demo QR Meja", icon: QrCode },
  ];

  const isAdminPage = pathname.startsWith("/admin");

  function renderSidebarContent(isMobileDrawer = false) {
    const compact = collapsed && !isMobileDrawer;

    return (
      <div className="flex flex-col h-full bg-[#5B3952] text-white select-none">
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <Link
            href="/pos"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 min-w-0"
          >
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0 overflow-hidden">
              {brand.logo ? (
                <img
                  src={brand.logo}
                  alt={brand.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Coffee className="w-5 h-5 text-amber-300" />
              )}
            </div>
            {!compact && (
              <div className="truncate">
                <p className="font-bold text-sm leading-tight truncate">
                  {brand.title}
                </p>
                <p className="text-[10px] text-purple-200/80 truncate">
                  {brand.subtitle}
                </p>
              </div>
            )}
          </Link>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg hover:bg-white/15"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              title={compact ? "Perlebar Sidebar" : "Kecilkan Sidebar"}
              className="hidden lg:flex p-1.5 rounded-lg hover:bg-white/15 text-purple-100"
            >
              {compact ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          <div className="space-y-1">
            {!compact && (
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-purple-200/70">
                Operasional Kafe
              </p>
            )}
            {mainItems.map((item) => {
              const Icon = item.icon;
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  title={compact ? item.label : undefined}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                    active
                      ? "bg-white text-[#5B3952] shadow-md"
                      : "text-purple-100 hover:bg-white/10"
                  } ${compact ? "justify-center" : ""}`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!compact && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>

          {user.role === "admin" && (
            <div className="space-y-1">
              {!compact && (
                <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-purple-200/70 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                  Dashboard Admin
                </p>
              )}

              {ADMIN_SUBMENUS.map((sub) => {
                const Icon = sub.icon;
                const active = isAdminPage && activeAdminTab === sub.id;

                if (isAdminPage && onSelectAdminTab) {
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        onSelectAdminTab(sub.id);
                        setMobileOpen(false);
                      }}
                      title={compact ? sub.label : undefined}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition text-left ${
                        active
                          ? "bg-[#017E84] text-white shadow-md"
                          : "text-purple-100 hover:bg-white/10"
                      } ${compact ? "justify-center" : ""}`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {!compact && <span className="truncate">{sub.label}</span>}
                    </button>
                  );
                }

                return (
                  <Link
                    key={sub.id}
                    href={`/admin?tab=${sub.id}`}
                    onClick={() => setMobileOpen(false)}
                    title={compact ? sub.label : undefined}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
                      active
                        ? "bg-[#017E84] text-white shadow-md"
                        : "text-purple-100 hover:bg-white/10"
                    } ${compact ? "justify-center" : ""}`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!compact && <span className="truncate">{sub.label}</span>}
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer: Offline Toggle, Sync & User */}
        <div className="p-3 border-t border-white/10 space-y-2.5 shrink-0">
          {onToggleOfflineSim && (
            <button
              type="button"
              onClick={onToggleOfflineSim}
              title="Klik untuk simulasi mode offline"
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition border ${
                isOffline
                  ? "bg-amber-400 text-gray-950 border-amber-300"
                  : "bg-emerald-500/20 text-emerald-100 border-emerald-400/40 hover:bg-emerald-500/30"
              } ${compact ? "justify-center" : ""}`}
            >
              {isOffline ? (
                <WifiOff className="w-4 h-4 shrink-0" />
              ) : (
                <Wifi className="w-4 h-4 shrink-0" />
              )}
              {!compact && (
                <span>{isOffline ? "Mode Offline Aktif" : "Status: Online"}</span>
              )}
            </button>
          )}

          {pendingSyncCount > 0 && onSyncNow && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isOffline || syncing}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-amber-300 text-gray-950 hover:bg-amber-200 disabled:opacity-60 ${
                compact ? "justify-center" : ""
              }`}
            >
              <RefreshCw
                className={`w-4 h-4 shrink-0 ${syncing ? "animate-spin" : ""}`}
              />
              {!compact && <span>Sync Transaksi ({pendingSyncCount})</span>}
            </button>
          )}

          <div
            className={`flex items-center gap-2.5 p-2 rounded-xl bg-black/20 ${
              compact ? "justify-center flex-col" : "justify-between"
            }`}
          >
            {!compact && (
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{user.name}</p>
                <span className="inline-block uppercase text-[10px] px-1.5 py-0.5 rounded bg-white/15 text-purple-100">
                  {user.role}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={handleLogout}
              title="Keluar"
              className="p-2 rounded-lg hover:bg-white/15 text-purple-100 transition shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Mobile Compact Header */}
      <div className="no-print lg:hidden sticky top-0 z-40 h-14 bg-[#5B3952] text-white px-4 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 -ml-2 rounded-lg hover:bg-white/15"
            aria-label="Buka Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold text-sm truncate">{brand.title}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {pendingSyncCount > 0 && onSyncNow && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isOffline || syncing}
              className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-300 text-gray-950 flex items-center gap-1 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3 h-3 ${syncing ? "animate-spin" : ""}`}
              />
              Sync ({pendingSyncCount})
            </button>
          )}
          {onToggleOfflineSim && (
            <button
              type="button"
              onClick={onToggleOfflineSim}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 ${
                isOffline
                  ? "bg-amber-400 text-gray-950"
                  : "bg-emerald-500/25 text-emerald-100"
              }`}
            >
              {isOffline ? (
                <WifiOff className="w-3 h-3" />
              ) : (
                <Wifi className="w-3 h-3" />
              )}
              {isOffline ? "Offline" : "Online"}
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="p-1.5 rounded-lg hover:bg-white/15"
            title="Keluar"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Desktop Fixed/Sticky Sidebar */}
      <aside
        className={`no-print hidden lg:block shrink-0 sticky top-0 h-screen shadow-xl z-30 transition-all duration-200 ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        {renderSidebarContent(false)}
      </aside>
    </>
  );
}
