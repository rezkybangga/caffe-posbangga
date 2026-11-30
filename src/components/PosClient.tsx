"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRightLeft,
  BellRing,
  ChefHat,
  Coffee,
  Gift,
  Layers,
  Minus,
  Plus,
  Printer,
  QrCode,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Split,
  Tag,
  Trash2,
  UserCheck,
  Utensils,
  X,
} from "lucide-react";
import SidebarNav from "./SidebarNav";
import { PaymentModal, ReceiptModal, SplitBillModal } from "./PosModals";
import { AppFooter, SystemTopBar } from "./SystemTopBar";
import {
  AnimatedToast,
  LoadingOverlay,
  type ToastNotice,
} from "./FeedbackUI";
import type {
  CafeSettings,
  CafeTable,
  Category,
  Floor,
  Member,
  OfflineQueuedOrder,
  Order,
  Product,
  Promo,
  SessionUser,
} from "@/lib/types";
import { formatIDR, isHappyHourActive, isImageSrc } from "@/lib/format";

const CACHE_KEY = "cafe_pos_bootstrap_cache_v1";
const OFFLINE_QUEUE_KEY = "cafe_pos_offline_queue_v1";

interface BootstrapPayload {
  settings: CafeSettings;
  floors: Floor[];
  tables: CafeTable[];
  categories: Category[];
  products: Product[];
  members: Member[];
  promos: Promo[];
  openOrders: Order[];
}

interface DraftCartItem {
  localId: string;
  product: Product;
  qty: number;
  notes: string;
}

export default function PosClient({
  user,
  initialData,
}: {
  user: SessionUser;
  initialData: BootstrapPayload;
}) {
  const [data, setData] = useState<BootstrapPayload>(initialData);
  const [view, setView] = useState<"floor" | "register">("floor");
  const [mobileRegTab, setMobileRegTab] = useState<"catalog" | "cart">("catalog");
  const [selectedFloorId, setSelectedFloorId] = useState<string>(
    initialData.floors[0]?.id || "flr-1"
  );
  const [selectedTable, setSelectedTable] = useState<CafeTable | null>(null);
  const [orderType, setOrderType] = useState<"dine_in" | "takeaway">("dine_in");
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [draftCart, setDraftCart] = useState<DraftCartItem[]>([]);

  // Catalog filters
  const [selectedCatId, setSelectedCatId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Transfer / Merge Table mode
  const [transferSourceTable, setTransferSourceTable] = useState<CafeTable | null>(null);
  const [qrPreviewTable, setQrPreviewTable] = useState<CafeTable | null>(null);

  // Modifiers modal
  const [noteTarget, setNoteTarget] = useState<{
    kind: "draft" | "server";
    id: string;
    name: string;
    modifiers: string[];
    currentNote: string;
  } | null>(null);
  const [noteInput, setNoteInput] = useState("");

  // Promo, Happy Hour, Loyalty
  const [selectedMemberId, setSelectedMemberId] = useState<string>("");
  const [redeemPoints, setRedeemPoints] = useState<number>(0);
  const [promoCodeInput, setPromoCodeInput] = useState<string>("");
  const [appliedPromoCode, setAppliedPromoCode] = useState<string>("");
  const [happyHourApplied, setHappyHourApplied] = useState<boolean>(
    initialData.settings.happy_hour_enabled &&
      isHappyHourActive(
        initialData.settings.happy_hour_start,
        initialData.settings.happy_hour_end
      )
  );

  // Payment / Split / Receipt Modals
  const [splitModalOpen, setSplitModalOpen] = useState(false);
  const [paymentConfig, setPaymentConfig] = useState<{
    open: boolean;
    amount: number;
    splitLabel: string;
    itemSplits?: Array<{ item_id: string; qty: number }>;
  }>({ open: false, amount: 0, splitLabel: "Full Payment" });
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  // Offline & Sync State
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [browserOffline, setBrowserOffline] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedOrder[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);

  const isOffline = simulatedOffline || browserOffline;

  const showToast = useCallback(
    (msg: string, type: "success" | "error" = "success") => {
      setNotice({
        id: Date.now(),
        title: type === "error" ? "Perhatian" : "Berhasil!",
        message: msg,
        type,
      });
      setTimeout(() => setNotice(null), 3600);
    },
    []
  );

  // Load cached queue and cache initial bootstrap
  useEffect(() => {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(initialData));
      const rawQueue = localStorage.getItem(OFFLINE_QUEUE_KEY);
      if (rawQueue) {
        setOfflineQueue(JSON.parse(rawQueue));
      }
    } catch {
      // ignore storage quota error
    }
  }, [initialData]);

  const refreshData = useCallback(async () => {
    if (isOffline) return;
    try {
      const res = await fetch("/api/bootstrap", { cache: "no-store" });
      if (!res.ok) return;
      const fresh = (await res.json()) as BootstrapPayload;
      setData(fresh);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(fresh));
      } catch {
        // ignore
      }
      if (selectedTable) {
        const updatedTbl = fresh.tables.find((t) => t.id === selectedTable.id) || null;
        setSelectedTable(updatedTbl);
        if (updatedTbl?.active_order) {
          setActiveOrder(updatedTbl.active_order);
        }
      }
    } catch {
      // ignore offline fetch failure
    }
  }, [isOffline, selectedTable]);

  // Poll every 8s when online so self-orders & KDS status stay fresh
  useEffect(() => {
    if (isOffline) return;
    const timer = setInterval(refreshData, 8000);
    return () => clearInterval(timer);
  }, [isOffline, refreshData]);

  const syncOfflineQueue = useCallback(async () => {
    if (isOffline || offlineQueue.length === 0) return;
    setSyncing(true);
    try {
      const res = await fetch("/api/orders/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orders: offlineQueue }),
      });
      if (res.ok) {
        const result = await res.json();
        const syncedSet = new Set<string>(result.syncedIds || []);
        const remaining = offlineQueue.filter(
          (q) => !syncedSet.has(q.client_sync_id)
        );
        setOfflineQueue(remaining);
        localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
        showToast(`${result.count} transaksi offline berhasil disinkronkan!`);
        await refreshData();
      }
    } finally {
      setSyncing(false);
    }
  }, [isOffline, offlineQueue, refreshData, showToast]);

  useEffect(() => {
    setBrowserOffline(!navigator.onLine);
    const onOnline = () => {
      setBrowserOffline(false);
    };
    const onOffline = () => {
      setBrowserOffline(true);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    if (!isOffline && offlineQueue.length > 0) {
      syncOfflineQueue();
    }
  }, [isOffline, offlineQueue.length, syncOfflineQueue]);

  // Floor Plan actions
  async function handleSelectTable(tbl: CafeTable) {
    if (transferSourceTable) {
      if (transferSourceTable.id === tbl.id) {
        setTransferSourceTable(null);
        return;
      }
      if (isOffline) {
        showToast("Pindah/Gabung meja memerlukan koneksi online");
        setTransferSourceTable(null);
        return;
      }
      const res = await fetch("/api/tables", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: tbl.active_order ? "merge" : "transfer",
          from_table_id: transferSourceTable.id,
          to_table_id: tbl.id,
        }),
      });
      if (res.ok) {
        showToast(
          tbl.active_order
            ? `Pesanan ${transferSourceTable.name} digabung ke ${tbl.name}`
            : `Meja ${transferSourceTable.name} dipindahkan ke ${tbl.name}`
        );
        setTransferSourceTable(null);
        await refreshData();
      }
      return;
    }

    setSelectedTable(tbl);
    setOrderType("dine_in");
    setDraftCart([]);
    setActiveOrder(tbl.active_order || null);
    setSelectedMemberId(tbl.active_order?.member_id || "");
    setAppliedPromoCode(tbl.active_order?.promo_code || "");
    setPromoCodeInput(tbl.active_order?.promo_code || "");
    setRedeemPoints(tbl.active_order?.points_redeemed || 0);
    setMobileRegTab(tbl.active_order ? "cart" : "catalog");
    setView("register");
  }

  function handleStartTakeaway() {
    setSelectedTable(null);
    setOrderType("takeaway");
    setActiveOrder(null);
    setDraftCart([]);
    setSelectedMemberId("");
    setAppliedPromoCode("");
    setPromoCodeInput("");
    setRedeemPoints(0);
    setMobileRegTab("catalog");
    setView("register");
  }

  async function handleClearServiceCall(e: React.MouseEvent, tableId: string) {
    e.stopPropagation();
    if (isOffline) return;
    await fetch("/api/tables", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clear_service", table_id: tableId }),
    });
    showToast("Status panggilan meja diselesaikan");
    await refreshData();
  }

  // Cart & Catalog logic
  function addProductToDraft(product: Product) {
    if (!product.available) return;
    setDraftCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id && i.notes === "");
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [
        ...prev,
        {
          localId: `${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          product,
          qty: 1,
          notes: "",
        },
      ];
    });
  }

  function updateDraftQty(localId: string, delta: number) {
    setDraftCart((prev) =>
      prev
        .map((item) =>
          item.localId === localId ? { ...item, qty: item.qty + delta } : item
        )
        .filter((item) => item.qty > 0)
    );
  }

  // Calculate preview totals combining server activeOrder + draftCart
  const calculations = useMemo(() => {
    const serverSubtotal = activeOrder?.subtotal || 0;
    const draftSubtotal = draftCart.reduce(
      (sum, item) => sum + item.qty * item.product.price,
      0
    );
    const subtotal = serverSubtotal + draftSubtotal;

    let discount = 0;
    if (happyHourApplied) {
      discount += Math.round((subtotal * data.settings.happy_hour_discount) / 100);
    }
    if (appliedPromoCode) {
      const promo = data.promos.find(
        (p) => p.code === appliedPromoCode && p.active
      );
      if (promo && subtotal >= promo.min_order) {
        discount +=
          promo.discount_type === "percent"
            ? Math.round((subtotal * promo.discount_value) / 100)
            : promo.discount_value;
      }
    }
    if (redeemPoints > 0) {
      discount += redeemPoints * data.settings.loyalty_point_value;
    }
    if (discount > subtotal) discount = subtotal;

    const netSubtotal = Math.max(0, subtotal - discount);
    const taxRate =
      orderType === "takeaway"
        ? data.settings.takeaway_tax_rate
        : data.settings.dine_in_tax_rate;
    const serviceRate =
      orderType === "takeaway"
        ? data.settings.takeaway_service_rate
        : data.settings.dine_in_service_rate;

    const taxAmount = Math.round((netSubtotal * taxRate) / 100);
    const serviceAmount = Math.round((netSubtotal * serviceRate) / 100);
    const total = netSubtotal + taxAmount + serviceAmount;
    const paidAmount = activeOrder?.paid_amount || 0;
    const remainingDue = Math.max(0, total - paidAmount);

    return {
      subtotal,
      discount,
      taxRate,
      taxAmount,
      serviceRate,
      serviceAmount,
      total,
      paidAmount,
      remainingDue,
    };
  }, [
    activeOrder,
    draftCart,
    happyHourApplied,
    appliedPromoCode,
    redeemPoints,
    orderType,
    data.settings,
    data.promos,
  ]);

  async function sendDraftToServer(): Promise<Order | null> {
    if (draftCart.length === 0 && activeOrder) {
      return activeOrder;
    }
    if (draftCart.length === 0) return null;

    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_id: activeOrder?.id || null,
        table_id: orderType === "dine_in" ? selectedTable?.id || null : null,
        order_type: orderType,
        source: "pos",
        member_id: selectedMemberId || null,
        promo_code: appliedPromoCode || null,
        happy_hour_applied: happyHourApplied,
        points_redeemed: redeemPoints,
        items: draftCart.map((d) => ({
          product_id: d.product.id,
          product_name: d.product.name,
          station: d.product.station,
          qty: d.qty,
          unit_price: d.product.price,
          notes: d.notes || null,
        })),
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || "Gagal mengirim pesanan");
    }
    const result = await res.json();
    setDraftCart([]);
    setActiveOrder(result.order);
    return result.order as Order;
  }

  async function handleSendToKitchen() {
    if (draftCart.length === 0) {
      showToast("Tidak ada item baru untuk dikirim ke Bar/Dapur", "error");
      return;
    }
    if (isOffline) {
      showToast("Mode Offline aktif: klik Bayar untuk menyimpan transaksi lokal");
      return;
    }
    setBusyLabel("Mengirim pesanan ke Bar & Dapur...");
    try {
      await sendDraftToServer();
      showToast("Pesanan diteruskan ke Bar & Kitchen Display!");
      await refreshData();
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Gagal mengirim pesanan", "error");
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleSyncOrderSettings(updates: {
    order_type?: "dine_in" | "takeaway";
    member_id?: string | null;
    promo_code?: string | null;
    happy_hour_applied?: boolean;
    points_redeemed?: number;
  }) {
    if (!activeOrder || isOffline) return;
    const res = await fetch(`/api/orders/${activeOrder.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      const json = await res.json();
      setActiveOrder(json.order);
    }
  }

  async function handleOpenCheckout(custom?: {
    amount: number;
    splitLabel: string;
    itemSplits?: Array<{ item_id: string; qty: number }>;
  }) {
    if (draftCart.length === 0 && !activeOrder) {
      showToast("Keranjang masih kosong");
      return;
    }

    if (!isOffline && draftCart.length > 0) {
      try {
        const updated = await sendDraftToServer();
        await refreshData();
        const due = custom
          ? custom.amount
          : Math.max(0, (updated?.total || 0) - (updated?.paid_amount || 0));
        setPaymentConfig({
          open: true,
          amount: due,
          splitLabel: custom?.splitLabel || "Full Payment",
          itemSplits: custom?.itemSplits,
        });
        return;
      } catch (e: unknown) {
        showToast(e instanceof Error ? e.message : "Gagal memproses pesanan");
        return;
      }
    }

    setPaymentConfig({
      open: true,
      amount: custom ? custom.amount : calculations.remainingDue,
      splitLabel: custom?.splitLabel || "Full Payment",
      itemSplits: custom?.itemSplits,
    });
  }

  async function handleConfirmPayment(payload: {
    method: "cash" | "qris" | "card" | "gift_card";
    amount: number;
    tip_amount: number;
    cash_received?: number;
    gift_card_code?: string;
    split_label?: string;
    item_splits?: Array<{ item_id: string; qty: number }>;
  }) {
    // OFFLINE PATH: save to local queue & show printable receipt
    if (isOffline) {
      const syncId = `off-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const orderNum = `OFF-${String(offlineQueue.length + 1).padStart(4, "0")}`;
      const queued: OfflineQueuedOrder = {
        client_sync_id: syncId,
        order_number: orderNum,
        table_id: orderType === "dine_in" ? selectedTable?.id || null : null,
        table_name: orderType === "dine_in" ? selectedTable?.name || null : null,
        order_type: orderType,
        member_id: selectedMemberId || null,
        promo_code: appliedPromoCode || null,
        happy_hour_applied: happyHourApplied,
        discount_amount: calculations.discount,
        points_redeemed: redeemPoints,
        subtotal: calculations.subtotal,
        tax_rate: calculations.taxRate,
        tax_amount: calculations.taxAmount,
        service_rate: calculations.serviceRate,
        service_amount: calculations.serviceAmount,
        tip_amount: payload.tip_amount,
        total: calculations.total,
        notes: "Transaksi Mode Offline",
        items: [
          ...(activeOrder?.items || []).map((i) => ({
            product_id: i.product_id,
            product_name: i.product_name,
            station: i.station,
            qty: i.qty,
            unit_price: i.unit_price,
            notes: i.notes,
          })),
          ...draftCart.map((d) => ({
            product_id: d.product.id,
            product_name: d.product.name,
            station: d.product.station,
            qty: d.qty,
            unit_price: d.product.price,
            notes: d.notes || null,
          })),
        ],
        payment: {
          amount: payload.amount,
          tip_amount: payload.tip_amount,
          method: payload.method,
          gift_card_code: payload.gift_card_code,
          cash_received: payload.cash_received,
          change_amount:
            payload.cash_received != null
              ? Math.max(0, payload.cash_received - (payload.amount + payload.tip_amount))
              : null,
          split_label: payload.split_label,
        },
        created_at: new Date().toISOString(),
      };

      const nextQueue = [...offlineQueue, queued];
      setOfflineQueue(nextQueue);
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(nextQueue));

      setPaymentConfig((p) => ({ ...p, open: false }));
      setDraftCart([]);
      setActiveOrder(null);
      setReceiptOrder({
        id: syncId,
        order_number: orderNum,
        table_id: queued.table_id,
        table_name: queued.table_name,
        order_type: queued.order_type,
        source: "offline_sync",
        status: "paid",
        member_id: queued.member_id,
        promo_code: queued.promo_code,
        happy_hour_applied: queued.happy_hour_applied,
        discount_amount: queued.discount_amount,
        points_redeemed: queued.points_redeemed,
        subtotal: queued.subtotal,
        tax_rate: queued.tax_rate,
        tax_amount: queued.tax_amount,
        service_rate: queued.service_rate,
        service_amount: queued.service_amount,
        tip_amount: queued.tip_amount,
        total: queued.total,
        paid_amount: queued.total,
        notes: queued.notes,
        created_at: queued.created_at,
        updated_at: queued.created_at,
        items: queued.items.map((it, idx) => ({
          id: `off-it-${idx}`,
          order_id: syncId,
          product_id: it.product_id,
          product_name: it.product_name,
          station: it.station,
          qty: it.qty,
          paid_qty: it.qty,
          unit_price: it.unit_price,
          notes: it.notes,
          kds_status: "served",
          created_at: queued.created_at,
        })),
        payments: [
          {
            id: `off-pay-${syncId}`,
            order_id: syncId,
            amount: payload.amount,
            tip_amount: payload.tip_amount,
            method: payload.method,
            split_label: "Offline Mode",
            created_at: queued.created_at,
          },
        ],
      });
      showToast("Transaksi disimpan di antrian Offline & siap sync saat online");
      return;
    }

    // ONLINE PATH
    if (!activeOrder) return;
    setBusyLabel("Memproses pembayaran & menyimpan transaksi...");
    try {
      const res = await fetch(`/api/orders/${activeOrder.id}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          mark_full: !payload.item_splits && payload.amount >= calculations.remainingDue,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Pembayaran gagal");
      }

      setPaymentConfig((p) => ({ ...p, open: false }));
      setSplitModalOpen(false);

      if (json.settled) {
        setReceiptOrder(json.order);
        setActiveOrder(null);
        setSelectedTable(null);
        setView("floor");
        showToast("Pembayaran lunas & meja dikosongkan!");
      } else {
        setActiveOrder(json.order);
        showToast("Pembayaran split bill tercatat! Sisa tagihan masih terbuka.");
      }
      await refreshData();
    } finally {
      setBusyLabel(null);
    }
  }

  const floorTables = data.tables.filter((t) => t.floor_id === selectedFloorId);
  const filteredProducts = data.products.filter((p) => {
    const matchCat = selectedCatId === "all" || p.category_id === selectedCatId;
    const matchQuery =
      !searchQuery ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.combo_items || "").toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchQuery;
  });

  const selectedMember = data.members.find((m) => m.id === selectedMemberId) || null;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F4F5F7]">
      <SidebarNav
        user={user}
        branding={{
          title: data.settings.sidebar_title,
          subtitle: data.settings.sidebar_subtitle,
          logo: data.settings.cafe_logo,
        }}
        isOffline={isOffline}
        onToggleOfflineSim={() => setSimulatedOffline((v) => !v)}
        pendingSyncCount={offlineQueue.length}
        onSyncNow={syncOfflineQueue}
        syncing={syncing}
      />

      <AnimatedToast notice={notice} onClose={() => setNotice(null)} />
      <LoadingOverlay show={Boolean(busyLabel)} label={busyLabel || ""} />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <SystemTopBar />

      {view === "floor" ? (
        <main className="flex-1 min-w-0 max-w-[1600px] w-full mx-auto p-4 sm:p-6 space-y-5">
          {/* Floor Plan Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-gray-200 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              {data.floors.map((flr) => (
                <button
                  key={flr.id}
                  type="button"
                  onClick={() => setSelectedFloorId(flr.id)}
                  className={`btn-touch px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 ${
                    selectedFloorId === flr.id
                      ? "bg-[#714B67] text-white shadow-sm"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  <Layers className="w-4 h-4" />
                  {flr.name}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setTransferSourceTable((prev) =>
                    prev ? null : floorTables.find((t) => t.active_order) || null
                  )
                }
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border flex items-center gap-2 transition ${
                  transferSourceTable
                    ? "bg-amber-100 border-amber-400 text-amber-900"
                    : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
                }`}
              >
                <ArrowRightLeft className="w-4 h-4" />
                {transferSourceTable
                  ? `Pilih Meja Tujuan (dari ${transferSourceTable.name})`
                  : "Pindah / Gabung Meja"}
              </button>

              <button
                type="button"
                onClick={handleStartTakeaway}
                className="px-4 py-2 rounded-xl bg-[#017E84] hover:bg-[#016267] text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm"
              >
                <ShoppingBag className="w-4 h-4" />
                Pesanan Takeaway
              </button>
            </div>
          </div>

          {/* Status Legend */}
          <div className="flex flex-wrap items-center gap-5 text-xs font-semibold text-gray-600 px-1">
            <span className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-white border-2 border-emerald-500" />
              Kosong (Tersedia)
            </span>
            <span className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-[#017E84]" />
              Terisi (Ada Pesanan)
            </span>
            <span className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-amber-500 animate-pulse" />
              Butuh Layanan / Self-Order Baru
            </span>
          </div>

          {/* Mobile/Tablet Responsive Table Cards (< md) */}
          <div className="md:hidden grid grid-cols-2 sm:grid-cols-3 gap-3">
            {floorTables.map((tbl) => {
              const isOccupied = Boolean(tbl.active_order) || tbl.status === "occupied";
              const needsService = tbl.status === "needs_service";
              return (
                <div
                  key={tbl.id}
                  onClick={() => handleSelectTable(tbl)}
                  className={`menu-touch-card relative cursor-pointer rounded-2xl p-4 border-2 shadow-sm flex flex-col items-center justify-center text-center min-h-[128px] ${
                    needsService
                      ? "bg-amber-50 border-amber-500 text-amber-950 ring-2 ring-amber-200"
                      : isOccupied
                      ? "bg-[#017E84] border-[#015d61] text-white"
                      : "bg-white border-emerald-500 text-gray-800"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-extrabold text-base">
                    <span>{tbl.name}</span>
                    {needsService && (
                      <BellRing className="w-4 h-4 text-amber-600 animate-bounce" />
                    )}
                  </div>
                  <span
                    className={`text-[11px] font-medium ${
                      isOccupied && !needsService ? "text-teal-100" : "text-gray-500"
                    }`}
                  >
                    {tbl.seats} Kursi
                  </span>
                  {tbl.active_order && (
                    <div
                      className={`mt-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        needsService
                          ? "bg-amber-200 text-amber-950"
                          : "bg-black/20 text-white"
                      }`}
                    >
                      {formatIDR(tbl.active_order.total)}
                    </div>
                  )}
                  {needsService && tbl.service_note && (
                    <button
                      type="button"
                      onClick={(e) => handleClearServiceCall(e, tbl.id)}
                      className="mt-1.5 text-[10px] bg-amber-600 text-white px-2.5 py-0.5 rounded-full"
                    >
                      Selesai
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setQrPreviewTable(tbl);
                    }}
                    className={`absolute top-2 right-2 w-7 h-7 rounded-full border flex items-center justify-center ${
                      isOccupied && !needsService
                        ? "bg-white text-[#017E84] border-teal-200"
                        : "bg-gray-900 text-white border-gray-700"
                    }`}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                  </button>
                  {isOccupied && !transferSourceTable && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setTransferSourceTable(tbl);
                      }}
                      className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-white text-gray-700 border border-gray-300 shadow flex items-center justify-center"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Visual Floor Plan Canvas (md+) */}
          <div className="hidden md:block bg-white rounded-2xl border border-gray-200 shadow-sm p-6 overflow-x-auto">
            <div
              className="relative min-w-[680px] h-[440px] rounded-xl border-2 border-dashed border-gray-200"
              style={{
                backgroundImage:
                  "radial-gradient(#d1d5db 1px, transparent 1px)",
                backgroundSize: "24px 24px",
              }}
            >
              {floorTables.map((tbl) => {
                const isOccupied = Boolean(tbl.active_order) || tbl.status === "occupied";
                const needsService = tbl.status === "needs_service";
                const shapeClass =
                  tbl.shape === "round"
                    ? "rounded-full w-32 h-32"
                    : tbl.shape === "rect"
                    ? "rounded-2xl w-44 h-32"
                    : "rounded-2xl w-36 h-32";

                return (
                  <div
                    key={tbl.id}
                    onClick={() => handleSelectTable(tbl)}
                    style={{ left: `${tbl.pos_x}px`, top: `${tbl.pos_y}px` }}
                    className={`menu-touch-card absolute cursor-pointer select-none flex flex-col items-center justify-center p-3 border-2 shadow-md ${shapeClass} ${
                      needsService
                        ? "bg-amber-50 border-amber-500 text-amber-950 ring-4 ring-amber-200/70"
                        : isOccupied
                        ? "bg-[#017E84] border-[#015d61] text-white"
                        : "bg-white border-emerald-500 text-gray-800 hover:bg-emerald-50/40"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-extrabold text-base">
                      <span>{tbl.name}</span>
                      {needsService && <BellRing className="w-4 h-4 text-amber-600 animate-bounce" />}
                    </div>

                    <span
                      className={`text-[11px] font-medium ${
                        isOccupied && !needsService ? "text-teal-100" : "text-gray-500"
                      }`}
                    >
                      {tbl.seats} Kursi
                    </span>

                    {tbl.active_order && (
                      <div
                        className={`mt-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          needsService
                            ? "bg-amber-200 text-amber-950"
                            : "bg-black/20 text-white"
                        }`}
                      >
                        {formatIDR(tbl.active_order.total)}
                      </div>
                    )}

                    {needsService && tbl.service_note && (
                      <button
                        type="button"
                        onClick={(e) => handleClearServiceCall(e, tbl.id)}
                        className="mt-1 text-[10px] bg-amber-600 text-white px-2 py-0.5 rounded-full hover:bg-amber-700"
                        title={tbl.service_note}
                      >
                        Tandai Selesai
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setQrPreviewTable(tbl);
                      }}
                      title="Lihat QR Self-Ordering Meja"
                      className={`absolute -top-2 -right-2 w-7 h-7 rounded-full shadow border flex items-center justify-center ${
                        isOccupied && !needsService
                          ? "bg-white text-[#017E84] border-teal-200"
                          : "bg-gray-900 text-white border-gray-700"
                      }`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>

                    {isOccupied && !transferSourceTable && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setTransferSourceTable(tbl);
                        }}
                        title="Pindah / Gabung meja ini"
                        className="absolute -bottom-2 -right-2 w-7 h-7 rounded-full bg-white text-gray-700 border border-gray-300 shadow flex items-center justify-center hover:bg-gray-100"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </main>
      ) : (
        /* POS REGISTER SCREEN */
        <main className="flex-1 min-w-0 max-w-[1600px] w-full mx-auto p-3 sm:p-4 flex flex-col lg:grid lg:grid-cols-12 gap-4">
          {/* Mobile / Tablet Switcher (< lg) */}
          <div className="lg:hidden flex items-center justify-between gap-2 bg-white p-2 rounded-2xl border border-gray-200 shadow-sm">
            <button
              type="button"
              onClick={() => setView("floor")}
              className="px-3 py-2 rounded-xl text-xs font-bold text-[#714B67] bg-purple-50 flex items-center gap-1 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Meja
            </button>
            <div className="flex-1 grid grid-cols-2 gap-1 bg-gray-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setMobileRegTab("catalog")}
                className={`py-2 rounded-lg text-xs font-bold transition ${
                  mobileRegTab === "catalog"
                    ? "bg-white text-[#714B67] shadow-sm"
                    : "text-gray-600"
                }`}
              >
                Menu Kafe
              </button>
              <button
                type="button"
                onClick={() => setMobileRegTab("cart")}
                className={`py-2 rounded-lg text-xs font-bold transition ${
                  mobileRegTab === "cart"
                    ? "bg-white text-[#017E84] shadow-sm"
                    : "text-gray-600"
                }`}
              >
                Keranjang ({draftCart.reduce((s, d) => s + d.qty, 0) + (activeOrder?.items.length || 0)})
              </button>
            </div>
          </div>

          {/* LEFT: Order Cart & Controls */}
          <section
            className={`lg:col-span-5 xl:col-span-4 bg-white rounded-2xl border border-gray-200 shadow-sm flex-col lg:max-h-[calc(100vh-5rem)] lg:sticky lg:top-4 ${
              mobileRegTab === "cart" ? "flex" : "hidden lg:flex"
            }`}
          >
            <div className="p-4 border-b border-gray-200 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setView("floor")}
                className="flex items-center gap-1.5 text-sm font-bold text-[#714B67] hover:underline"
              >
                <ArrowLeft className="w-4 h-4" /> Denah Meja
              </button>

              <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setOrderType("dine_in");
                    handleSyncOrderSettings({ order_type: "dine_in" });
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 ${
                    orderType === "dine_in"
                      ? "bg-white text-[#714B67] shadow-sm"
                      : "text-gray-600"
                  }`}
                >
                  <Utensils className="w-3.5 h-3.5" /> Dine-In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrderType("takeaway");
                    handleSyncOrderSettings({ order_type: "takeaway" });
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 ${
                    orderType === "takeaway"
                      ? "bg-white text-[#017E84] shadow-sm"
                      : "text-gray-600"
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5" /> Takeaway
                </button>
              </div>
            </div>

            <div className="px-4 py-2.5 bg-purple-50/70 border-b border-purple-100 flex items-center justify-between text-xs">
              <span className="font-bold text-[#714B67]">
                {selectedTable && orderType === "dine_in"
                  ? `Meja ${selectedTable.name} (${selectedTable.seats} Kursi)`
                  : "Pesanan Takeaway / Counter"}
              </span>
              <span className="text-gray-500 font-mono">
                {activeOrder ? activeOrder.order_number : "Pesanan Baru"}
              </span>
            </div>

            {/* Loyalty Member, Promo, Happy Hour Bar */}
            <div className="px-4 py-2.5 border-b border-gray-100 space-y-2 bg-gray-50/60">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#017E84] shrink-0" />
                <select
                  value={selectedMemberId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedMemberId(id);
                    setRedeemPoints(0);
                    handleSyncOrderSettings({ member_id: id || null, points_redeemed: 0 });
                  }}
                  className="flex-1 text-xs rounded-lg border border-gray-300 bg-white px-2.5 py-1.5"
                >
                  <option value="">-- Tamu Umum (Non-Member) --</option>
                  {data.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.tier} • {m.points} Poin)
                    </option>
                  ))}
                </select>
                {selectedMember && selectedMember.points > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = redeemPoints > 0 ? 0 : Math.min(selectedMember.points, 20);
                      setRedeemPoints(next);
                      handleSyncOrderSettings({ points_redeemed: next });
                    }}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${
                      redeemPoints > 0
                        ? "bg-amber-500 text-white border-amber-500"
                        : "bg-white text-amber-700 border-amber-300"
                    }`}
                  >
                    {redeemPoints > 0 ? `-${redeemPoints} Poin` : "Tukar Poin"}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#714B67] shrink-0" />
                <input
                  type="text"
                  value={promoCodeInput}
                  onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                  placeholder="Kode promo (cth: NGOPI10)"
                  className="flex-1 text-xs rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 uppercase"
                />
                <button
                  type="button"
                  onClick={() => {
                    const found = data.promos.find(
                      (p) => p.code === promoCodeInput.trim() && p.active
                    );
                    if (!found && promoCodeInput.trim()) {
                      showToast("Kode promo tidak ditemukan / tidak aktif");
                      return;
                    }
                    const code = found ? found.code : "";
                    setAppliedPromoCode(code);
                    handleSyncOrderSettings({ promo_code: code || null });
                    if (found) showToast(`Promo ${found.code} diterapkan!`);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-gray-800 text-white text-[11px] font-bold"
                >
                  Pakai
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !happyHourApplied;
                    setHappyHourApplied(next);
                    handleSyncOrderSettings({ happy_hour_applied: next });
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 border ${
                    happyHourApplied
                      ? "bg-pink-600 text-white border-pink-600"
                      : "bg-white text-gray-600 border-gray-300"
                  }`}
                >
                  <Sparkles className="w-3 h-3" /> HH {data.settings.happy_hour_discount}%
                </button>
              </div>
            </div>

            {/* Cart Items List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {activeOrder?.items.map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-xl border border-teal-200 bg-teal-50/40 space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-gray-900">
                          {item.qty}x {item.product_name}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${
                            item.station === "bar"
                              ? "bg-purple-100 text-purple-800"
                              : "bg-orange-100 text-orange-800"
                          }`}
                        >
                          {item.station === "bar" ? "Bar" : "Dapur"}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 font-semibold">
                          {item.kds_status}
                        </span>
                      </div>
                      {item.notes && (
                        <p className="text-[11px] text-amber-800 font-medium mt-0.5">
                          Catatan: {item.notes}
                        </p>
                      )}
                      {item.paid_qty > 0 && (
                        <p className="text-[10px] text-emerald-700 font-semibold">
                          Sudah dibayar: {item.paid_qty}x
                        </p>
                      )}
                    </div>
                    <span className="text-xs font-bold text-gray-800">
                      {formatIDR(item.qty * item.unit_price)}
                    </span>
                  </div>
                </div>
              ))}

              {draftCart.map((item) => (
                <div
                  key={item.localId}
                  className="p-2.5 rounded-xl border border-gray-200 bg-white shadow-sm space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-2">
                      {isImageSrc(item.product.image_emoji) ? (
                        <img
                          src={item.product.image_emoji}
                          alt={item.product.name}
                          className="w-8 h-8 rounded-lg object-cover shrink-0 border border-gray-200"
                        />
                      ) : (
                        <span className="text-lg shrink-0">{item.product.image_emoji}</span>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-gray-900 truncate">
                          {item.product.name}
                        </p>
                        <p className="text-[11px] text-gray-500">
                          {formatIDR(item.product.price)} •{" "}
                          {item.product.station === "bar" ? "Barista" : "Dapur"}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#714B67]">
                      {formatIDR(item.qty * item.product.price)}
                    </span>
                  </div>

                  {item.notes && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded">
                      * {item.notes}
                    </p>
                  )}

                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setNoteTarget({
                          kind: "draft",
                          id: item.localId,
                          name: item.product.name,
                          modifiers: item.product.modifiers,
                          currentNote: item.notes,
                        });
                        setNoteInput(item.notes);
                      }}
                      className="text-[11px] font-semibold text-[#017E84] hover:underline"
                    >
                      + Catatan (Less Sugar/Extra Shot)
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateDraftQty(item.localId, -1)}
                        className="w-6 h-6 rounded-md bg-gray-100 hover:bg-gray-200 flex items-center justify-center"
                      >
                        {item.qty === 1 ? (
                          <Trash2 className="w-3 h-3 text-red-500" />
                        ) : (
                          <Minus className="w-3 h-3" />
                        )}
                      </button>
                      <span className="w-5 text-center text-xs font-bold">{item.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateDraftQty(item.localId, 1)}
                        className="w-6 h-6 rounded-md bg-gray-100 hover:bg-gray-200 flex items-center justify-center"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              {draftCart.length === 0 && !activeOrder && (
                <div className="py-12 text-center text-gray-400 text-xs space-y-2">
                  <Coffee className="w-8 h-8 mx-auto opacity-40" />
                  <p>Pilih menu di sebelah kanan untuk mulai mencatat pesanan</p>
                </div>
              )}
            </div>

            {/* Totals & Action Buttons */}
            <div className="p-4 border-t border-gray-200 bg-gray-50 space-y-3 rounded-b-2xl">
              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-gray-600">
                  <span>Subtotal</span>
                  <span>{formatIDR(calculations.subtotal)}</span>
                </div>
                {calculations.discount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Diskon / Promo / Poin</span>
                    <span>-{formatIDR(calculations.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-gray-600">
                  <span>
                    Pajak {orderType === "dine_in" ? "Dine-In" : "Takeaway"} ({calculations.taxRate}%)
                  </span>
                  <span>{formatIDR(calculations.taxAmount)}</span>
                </div>
                {calculations.serviceAmount > 0 && (
                  <div className="flex justify-between text-gray-600">
                    <span>Biaya Layanan ({calculations.serviceRate}%)</span>
                    <span>{formatIDR(calculations.serviceAmount)}</span>
                  </div>
                )}
                {calculations.paidAmount > 0 && (
                  <div className="flex justify-between text-teal-700 font-semibold">
                    <span>Sudah Dibayar (Split)</span>
                    <span>-{formatIDR(calculations.paidAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold text-gray-900 pt-1.5 border-t border-gray-200">
                  <span>Sisa Tagihan</span>
                  <span className="text-[#714B67]">{formatIDR(calculations.remainingDue)}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleSendToKitchen}
                  disabled={draftCart.length === 0}
                  className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-gray-950 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" /> Kirim Bar/Dapur
                </button>
                <button
                  type="button"
                  disabled={!activeOrder || isOffline}
                  onClick={() => setSplitModalOpen(true)}
                  className="py-2.5 px-3 rounded-xl bg-white border border-gray-300 hover:bg-gray-100 disabled:opacity-50 text-gray-800 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Split className="w-3.5 h-3.5" /> Pisah Tagihan
                </button>
              </div>

              <div className="flex gap-2">
                {activeOrder && (
                  <button
                    type="button"
                    onClick={() => setReceiptOrder(activeOrder)}
                    className="px-3 py-3 rounded-xl border border-gray-300 bg-white hover:bg-gray-100 text-gray-700"
                    title="Lihat / Cetak Struk"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenCheckout()}
                  disabled={calculations.remainingDue <= 0 && draftCart.length === 0}
                  className="flex-1 py-3 rounded-xl bg-[#017E84] hover:bg-[#016267] disabled:opacity-50 text-white font-extrabold text-sm shadow-md"
                >
                  Bayar {formatIDR(calculations.remainingDue)}
                </button>
              </div>
            </div>
          </section>

          {/* RIGHT: Product Catalog */}
          <section
            className={`lg:col-span-7 xl:col-span-8 flex-col gap-3 ${
              mobileRegTab === "catalog" ? "flex" : "hidden lg:flex"
            }`}
          >
            <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-sm space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kopi, matcha, croissant, atau paket kombo..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#714B67] text-sm"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCatId("all")}
                  className={`btn-touch px-3.5 py-1.5 rounded-full text-xs font-bold ${
                    selectedCatId === "all"
                      ? "bg-[#714B67] text-white shadow-sm"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  Semua Menu
                </button>
                {data.categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCatId(cat.id)}
                    className={`btn-touch px-3.5 py-1.5 rounded-full text-xs font-bold ${
                      selectedCatId === cat.id
                        ? "bg-[#714B67] text-white shadow-sm"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 overflow-y-auto pb-4">
              {filteredProducts.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  disabled={!product.available}
                  onClick={() => addProductToDraft(product)}
                  className={`group text-left bg-white rounded-2xl border p-4 flex flex-col justify-between gap-2 shadow-sm ${
                    !product.available
                      ? "opacity-50 cursor-not-allowed"
                      : "menu-touch-card hover:border-[#714B67]"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      {isImageSrc(product.image_emoji) ? (
                        <img
                          src={product.image_emoji}
                          alt={product.name}
                          className="w-12 h-12 rounded-xl object-cover border border-gray-200 shrink-0 transition-transform duration-300 group-hover:scale-110"
                        />
                      ) : (
                        <span className="text-3xl transition-transform duration-200 group-hover:scale-110 inline-block">
                          {product.image_emoji}
                        </span>
                      )}
                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                            product.station === "bar"
                              ? "bg-purple-100 text-purple-800"
                              : "bg-orange-100 text-orange-800"
                          }`}
                        >
                          {product.station === "bar" ? (
                            <Coffee className="w-2.5 h-2.5" />
                          ) : (
                            <ChefHat className="w-2.5 h-2.5" />
                          )}
                          {product.station === "bar" ? "Bar" : "Dapur"}
                        </span>
                        {product.is_combo && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 flex items-center gap-1">
                            <Gift className="w-2.5 h-2.5" /> Kombo
                          </span>
                        )}
                      </div>
                    </div>

                    <h4 className="font-bold text-sm text-gray-900 leading-snug">
                      {product.name}
                    </h4>
                    {product.combo_items && (
                      <p className="text-[11px] text-blue-700 font-medium">
                        {product.combo_items}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
                    <span className="font-extrabold text-sm text-[#714B67]">
                      {formatIDR(product.price)}
                    </span>
                    <span className="w-6 h-6 rounded-full bg-purple-50 text-[#714B67] group-hover:bg-[#714B67] group-hover:text-white group-hover:rotate-90 transition-all duration-200 flex items-center justify-center">
                      <Plus className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {/* Mobile Sticky Cart Summary Bar */}
            {(draftCart.length > 0 || activeOrder) && (
              <div className="lg:hidden sticky bottom-3 z-20">
                <button
                  type="button"
                  onClick={() => setMobileRegTab("cart")}
                  className="w-full bg-[#017E84] text-white rounded-2xl px-4 py-3.5 shadow-xl flex items-center justify-between text-sm font-bold"
                >
                  <span>
                    Lihat Keranjang ({draftCart.reduce((s, d) => s + d.qty, 0) + (activeOrder?.items.length || 0)} item)
                  </span>
                  <span>{formatIDR(calculations.remainingDue)} →</span>
                </button>
              </div>
            )}
          </section>
        </main>
      )}

      {/* Note / Modifier Modal */}
      {noteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Catatan Bar/Dapur — {noteTarget.name}</h3>
              <button onClick={() => setNoteTarget(null)}>
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {noteTarget.modifiers.map((mod) => (
                <button
                  key={mod}
                  type="button"
                  onClick={() =>
                    setNoteInput((prev) =>
                      prev ? (prev.includes(mod) ? prev : `${prev}, ${mod}`) : mod
                    )
                  }
                  className="px-3 py-1.5 rounded-full text-xs font-semibold bg-purple-50 text-[#714B67] border border-purple-200 hover:bg-purple-100"
                >
                  + {mod}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Contoh: Less sugar, extra hot..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteTarget(null)}
                className="px-4 py-2 rounded-xl border text-sm font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftCart((prev) =>
                    prev.map((d) =>
                      d.localId === noteTarget.id ? { ...d, notes: noteInput } : d
                    )
                  );
                  setNoteTarget(null);
                }}
                className="px-4 py-2 rounded-xl bg-[#714B67] text-white text-sm font-bold"
              >
                Simpan Catatan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Table Preview Modal */}
      {qrPreviewTable && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 text-center space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">
                QR Self-Order Meja {qrPreviewTable.name}
              </h3>
              <button onClick={() => setQrPreviewTable(null)}>
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <img
              src={`/api/qr?url=${encodeURIComponent(
                typeof window !== "undefined"
                  ? `${window.location.origin}/order/${qrPreviewTable.id}`
                  : `/order/${qrPreviewTable.id}`
              )}`}
              alt="QR Meja"
              className="w-48 h-48 mx-auto rounded-xl border p-2"
            />
            <p className="text-xs text-gray-500">
              Pelanggan cukup scan QR ini untuk lihat menu, pesan ke Bar/Dapur, dan bayar mandiri.
            </p>
            <a
              href={`/order/${qrPreviewTable.id}`}
              target="_blank"
              rel="noreferrer"
              className="block w-full py-2.5 rounded-xl bg-[#017E84] text-white text-sm font-bold"
            >
              Buka Halaman Self-Order Meja {qrPreviewTable.name}
            </a>
          </div>
        </div>
      )}

      {activeOrder && (
        <SplitBillModal
          open={splitModalOpen}
          onClose={() => setSplitModalOpen(false)}
          order={activeOrder}
          onProceedSplitPayment={(cfg) => {
            setSplitModalOpen(false);
            handleOpenCheckout(cfg);
          }}
        />
      )}

      <PaymentModal
        open={paymentConfig.open}
        onClose={() => setPaymentConfig((p) => ({ ...p, open: false }))}
        totalDue={paymentConfig.amount}
        orderNumber={activeOrder?.order_number || "BARU"}
        tableName={orderType === "dine_in" ? selectedTable?.name || null : null}
        orderType={orderType}
        splitLabel={paymentConfig.splitLabel}
        itemSplits={paymentConfig.itemSplits}
        onConfirmPayment={handleConfirmPayment}
      />

      <ReceiptModal
        order={receiptOrder}
        settings={data.settings}
        onClose={() => setReceiptOrder(null)}
      />

        <AppFooter />
      </div>
    </div>
  );
}
