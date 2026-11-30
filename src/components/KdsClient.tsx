"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ChefHat,
  Clock,
  Coffee,
  Flame,
  Printer,
  RefreshCw,
  CheckCircle2,
  QrCode,
} from "lucide-react";
import SidebarNav from "./SidebarNav";
import { AppFooter, SystemTopBar } from "./SystemTopBar";
import {
  AnimatedToast,
  LoadingOverlay,
  type ToastNotice,
} from "./FeedbackUI";
import type { CafeSettings, SessionUser } from "@/lib/types";
import { formatTime } from "@/lib/format";

interface KdsTicket {
  id: string;
  order_id: string;
  order_number: string;
  order_type: string;
  source: string;
  table_name: string | null;
  product_id: string;
  product_name: string;
  station: "bar" | "kitchen";
  qty: number;
  notes: string | null;
  kds_status: "pending" | "preparing" | "ready" | "served";
  created_at: string;
}

export default function KdsClient({
  user,
  initialSettings,
}: {
  user: SessionUser;
  initialSettings?: CafeSettings;
}) {
  const [station, setStation] = useState<"all" | "bar" | "kitchen">("all");
  const [tickets, setTickets] = useState<KdsTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [printTicket, setPrintTicket] = useState<KdsTicket | null>(null);
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    try {
      const qs = station === "all" ? "" : `?station=${station}`;
      const res = await fetch(`/api/kds${qs}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setTickets(json.tickets || []);
      }
    } finally {
      setLoading(false);
    }
  }, [station]);

  useEffect(() => {
    loadTickets();
    const timer = setInterval(loadTickets, 4000);
    return () => clearInterval(timer);
  }, [loadTickets]);

  async function updateStatus(itemId: string, nextStatus: KdsTicket["kds_status"]) {
    setBusyLabel("Memperbarui status pesanan...");
    try {
      await fetch("/api/kds", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item_id: itemId, kds_status: nextStatus }),
      });
      const label =
        nextStatus === "preparing"
          ? "Pesanan mulai dibuat"
          : nextStatus === "ready"
          ? "Pesanan siap saji!"
          : "Pesanan selesai diantar!";
      setNotice({
        id: Date.now(),
        title: "Status Diperbarui",
        message: label,
        type: "success",
      });
      setTimeout(() => setNotice(null), 3000);
      await loadTickets();
    } finally {
      setBusyLabel(null);
    }
  }

  function minutesSince(iso: string) {
    return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  }

  const pendingCount = tickets.filter((t) => t.kds_status === "pending").length;
  const preparingCount = tickets.filter((t) => t.kds_status === "preparing").length;
  const readyCount = tickets.filter((t) => t.kds_status === "ready").length;

  return (
    <div className="min-h-screen bg-[#181920] text-white flex flex-col lg:flex-row">
      <SidebarNav
        user={user}
        branding={{
          title: initialSettings?.sidebar_title,
          subtitle: initialSettings?.sidebar_subtitle,
          logo: initialSettings?.cafe_logo,
        }}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <SystemTopBar dark />
        <AnimatedToast notice={notice} onClose={() => setNotice(null)} />
        <LoadingOverlay show={Boolean(busyLabel)} label={busyLabel || ""} />

      <main className="flex-1 min-w-0 max-w-[1600px] w-full mx-auto p-4 sm:p-6 space-y-5">
        {/* KDS Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-[#232530] p-4 rounded-2xl border border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "all", label: "Semua Stasiun", icon: Flame },
              { id: "bar", label: "Stasiun Bar (Barista)", icon: Coffee },
              { id: "kitchen", label: "Stasiun Dapur (Kitchen)", icon: ChefHat },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = station === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStation(tab.id as typeof station)}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition ${
                    active
                      ? "bg-[#017E84] text-white shadow-md"
                      : "bg-white/5 text-gray-300 hover:bg-white/10"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 font-bold">
              Menunggu: {pendingCount}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-blue-500/20 text-blue-300 font-bold">
              Diproses: {preparingCount}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold">
              Siap Saji: {readyCount}
            </span>
            <button
              type="button"
              onClick={loadTickets}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
              title="Refresh Tiket"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tickets Grid */}
        {loading ? (
          <div className="text-center py-20 text-gray-400 text-sm">
            Memuat antrian Bar & Dapur...
          </div>
        ) : tickets.length === 0 ? (
          <div className="bg-[#232530] rounded-2xl border border-white/10 py-20 text-center space-y-2">
            <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-400 opacity-70" />
            <p className="text-base font-bold text-gray-200">Semua pesanan sudah selesai!</p>
            <p className="text-xs text-gray-400">
              Tiket baru dari kasir POS atau Self-Order QR akan otomatis muncul di sini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {tickets.map((t) => {
              const mins = minutesSince(t.created_at);
              const statusColor =
                t.kds_status === "pending"
                  ? "border-amber-500/70 bg-[#262421]"
                  : t.kds_status === "preparing"
                  ? "border-blue-500/70 bg-[#1f2533]"
                  : "border-emerald-500/70 bg-[#1c2c27]";

              return (
                <div
                  key={t.id}
                  className={`menu-touch-card animate-fade-in-up rounded-2xl border-2 p-4 flex flex-col justify-between gap-4 shadow-lg ${statusColor}`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2.5">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-base text-white">
                            {t.table_name ? `Meja ${t.table_name}` : "Takeaway"}
                          </span>
                          {t.source === "self_order" && (
                            <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-purple-500/30 text-purple-200 font-bold">
                              <QrCode className="w-3 h-3" /> QR
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-400 font-mono">
                          {t.order_number} • {formatTime(t.created_at)}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            t.station === "bar"
                              ? "bg-purple-500/30 text-purple-200"
                              : "bg-orange-500/30 text-orange-200"
                          }`}
                        >
                          {t.station === "bar" ? "BARISTA" : "DAPUR"}
                        </span>
                        <span
                          className={`text-[11px] font-bold flex items-center gap-1 ${
                            mins >= 10 ? "text-red-400" : "text-gray-300"
                          }`}
                        >
                          <Clock className="w-3 h-3" /> {mins} mnt
                        </span>
                      </div>
                    </div>

                    <div>
                      <p className="text-lg font-extrabold text-white">
                        {t.qty}x {t.product_name}
                      </p>
                      {t.notes && (
                        <div className="mt-2 px-3 py-2 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-200 text-xs font-bold">
                          Catatan: {t.notes}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="no-print flex items-center gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setPrintTicket(t);
                        setTimeout(() => window.print(), 100);
                      }}
                      className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-gray-200"
                      title="Cetak Tiket Stasiun"
                    >
                      <Printer className="w-4 h-4" />
                    </button>

                    {t.kds_status === "pending" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(t.id, "preparing")}
                        className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                      >
                        Mulai Buat
                      </button>
                    )}

                    {t.kds_status === "preparing" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(t.id, "ready")}
                        className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                      >
                        Tandai Siap Saji
                      </button>
                    )}

                    {t.kds_status === "ready" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(t.id, "served")}
                        className="flex-1 py-2.5 rounded-xl bg-gray-100 hover:bg-white text-gray-900 text-xs font-bold"
                      >
                        Selesai Diantar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Printable Kitchen/Bar Ticket */}
        {printTicket && (
          <div className="hidden print-only bg-white text-black p-4 font-mono text-xs border">
            <p className="font-bold text-sm">
              TIKET {printTicket.station === "bar" ? "BARISTA" : "DAPUR"}
            </p>
            <p>
              {printTicket.table_name ? `Meja ${printTicket.table_name}` : "Takeaway"} —{" "}
              {printTicket.order_number}
            </p>
            <hr className="my-2" />
            <p className="font-bold text-base">
              {printTicket.qty}x {printTicket.product_name}
            </p>
            {printTicket.notes && <p>Catatan: {printTicket.notes}</p>}
          </div>
        )}
      </main>
        <AppFooter dark />
      </div>
    </div>
  );
}
