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
  const [profile, setProfile] = useState({
    name: user.name,
    avatar: user.avatar || "",
  });

  useEffect(() => {
    setProfile({
      name: user.name,
      avatar: user.avatar || "",
    });
  }, [user.name, user.avatar]);

  useEffect(() => {
    function handleProfileEvent(e: Event) {
      const detail = (e as CustomEvent).detail as {
        name?: string;
        avatar?: string;
      };
      if (detail) {
        setProfile({
          name: detail.name || user.name,
          avatar: detail.avatar || "",
        });
      }
    }
    window.addEventListener("user-profile-updated", handleProfileEvent);
    return () =>
      window.removeEventListener("user-profile-updated", handleProfileEvent);
  }, [user.name]);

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
  const userInitial = (profile.name || user.username || "U").charAt(0).toUpperCase();

  function renderSidebarContent(isMobileDrawer = false) {
    const compact = collapsed && !isMobileDrawer;

    return (
      <div className="flex flex-col h-full bg-gradient-to-b from-[#231420] via-[#351F30] to-[#1A1018] text-white select-none border-r border-white/10">
        {/* Brand Header */}
        <div className="h-[68px] px-4 flex items-center justify-between border-b border-white/10 bg-black/15 shrink-0">
          <Link
            href="/pos"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-3 min-w-0 group"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-300/25 to-purple-400/20 ring-1 ring-amber-300/40 flex items-center justify-center shrink-0 overflow-hidden shadow-inner transition-transform duration-200 group-hover:scale-105">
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
                <p className="font-extrabold text-sm leading-tight tracking-tight truncate text-white">
                  {brand.title}
                </p>
                <p className="text-[10px] font-medium text-amber-200/80 truncate mt-0.5">
                  {brand.subtitle}
                </p>
              </div>
            )}
          </Link>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/15 active:scale-90 transition"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              title={compact ? "Perlebar Sidebar" : "Kecilkan Sidebar"}
              className="hidden lg:flex p-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-purple-200 hover:text-white active:scale-90 transition"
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
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6 no-scrollbar">
          {/* Operational Section */}
          <div className="space-y-1.5">
            {!compact && (
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-purple-200/50">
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
                  className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 ease-out active:scale-[0.96] ${
                    active
                      ? "bg-gradient-to-r from-white to-purple-50 text-[#351F30] shadow-lg shadow-black/25"
                      : "text-purple-100/85 hover:bg-white/10 hover:text-white hover:translate-x-1"
                  } ${compact ? "justify-center" : ""}`}
                >
                  {active && !compact && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#017E84]" />
                  )}
                  <span
                    className={`flex items-center justify-center w-7 h-7 rounded-lg transition-transform duration-200 group-hover:scale-110 ${
                      active
                        ? "bg-[#714B67]/10 text-[#714B67]"
                        : "bg-white/5 text-purple-200 group-hover:bg-white/15 group-hover:text-amber-300"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                  </span>
                  {!compact && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>

          {/* Admin Section */}
          {user.role === "admin" && (
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              {!compact && (
                <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-purple-200/50 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                  Dashboard Admin
                </p>
              )}

              {ADMIN_SUBMENUS.map((sub) => {
                const Icon = sub.icon;
                const active = isAdminPage && activeAdminTab === sub.id;
                const itemClasses = `group relative w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 ease-out text-left active:scale-[0.96] ${
                  active
                    ? "bg-gradient-to-r from-[#017E84] to-[#0299A0] text-white shadow-lg shadow-[#017E84]/30"
                    : "text-purple-100/80 hover:bg-white/10 hover:text-white hover:translate-x-1"
                } ${compact ? "justify-center" : ""}`;

                const iconBox = (
                  <span
                    className={`flex items-center justify-center w-7 h-7 rounded-lg transition-transform duration-200 group-hover:scale-110 ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-white/5 text-purple-200 group-hover:bg-white/15 group-hover:text-amber-300"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                  </span>
                );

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
                      className={itemClasses}
                    >
                      {active && !compact && (
                        <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-amber-300" />
                      )}
                      {iconBox}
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
                    className={itemClasses}
                  >
                    {active && !compact && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-amber-300" />
                    )}
                    {iconBox}
                    {!compact && <span className="truncate">{sub.label}</span>}
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer: Connection & Profile Card */}
        <div className="p-3 border-t border-white/10 bg-black/20 space-y-2.5 shrink-0">
          {onToggleOfflineSim && (
            <button
              type="button"
              onClick={onToggleOfflineSim}
              title="Klik untuk simulasi mode offline"
              className={`btn-touch w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border ${
                isOffline
                  ? "bg-amber-400 text-gray-950 border-amber-300 shadow"
                  : "bg-emerald-500/15 text-emerald-200 border-emerald-400/30 hover:bg-emerald-500/25"
              } ${compact ? "justify-center" : ""}`}
            >
              {isOffline ? (
                <WifiOff className="w-4 h-4 shrink-0" />
              ) : (
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
                </span>
              )}
              {!compact && (
                <span>{isOffline ? "Mode Offline Aktif" : "Sistem Online"}</span>
              )}
            </button>
          )}

          {pendingSyncCount > 0 && onSyncNow && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isOffline || syncing}
              className={`btn-touch w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-amber-300 text-gray-950 hover:bg-amber-200 disabled:opacity-60 ${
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
            className={`flex items-center gap-2.5 p-2.5 rounded-xl bg-white/5 border border-white/10 ${
              compact ? "justify-center flex-col" : "justify-between"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 text-gray-950 font-extrabold text-xs flex items-center justify-center shrink-0 shadow overflow-hidden ring-1 ring-white/25">
                {profile.avatar ? (
                  <img
                    src={profile.avatar}
                    alt={profile.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  userInitial
                )}
              </div>
              {!compact && (
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate text-white">{profile.name}</p>
                  <span className="inline-block uppercase text-[9px] font-bold tracking-wider px-1.5 py-0.5 rounded bg-white/15 text-amber-200">
                    {user.role}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              title="Keluar"
              className="btn-touch p-2 rounded-lg bg-white/5 hover:bg-red-500/25 text-purple-200 hover:text-red-200 shrink-0"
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
      <div className="no-print lg:hidden sticky top-0 z-40 h-14 bg-gradient-to-r from-[#231420] via-[#3A2135] to-[#231420] text-white px-4 flex items-center justify-between shadow-lg border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="btn-touch p-2 -ml-2 rounded-xl bg-white/10 hover:bg-white/20"
            aria-label="Buka Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="w-7 h-7 rounded-lg bg-white/15 flex items-center justify-center overflow-hidden shrink-0">
            {brand.logo ? (
              <img
                src={brand.logo}
                alt={brand.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <Coffee className="w-4 h-4 text-amber-300" />
            )}
          </div>
          <span className="font-bold text-sm truncate">{brand.title}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {pendingSyncCount > 0 && onSyncNow && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isOffline || syncing}
              className="btn-touch px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-300 text-gray-950 flex items-center gap-1 disabled:opacity-60"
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
              className={`btn-touch px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 ${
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
            className="btn-touch p-1.5 rounded-lg bg-white/10 hover:bg-red-500/30"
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
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10 animate-fade-in-up">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Desktop Fixed/Sticky Sidebar */}
      <aside
        className={`no-print hidden lg:block shrink-0 sticky top-0 h-screen shadow-2xl z-30 transition-all duration-300 ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        {renderSidebarContent(false)}
      </aside>
    </>
  );
}
