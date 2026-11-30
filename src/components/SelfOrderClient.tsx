"use client";

import { useMemo, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  Coffee,
  Flame,
  Gift,
  MapPin,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
  X,
} from "lucide-react";
import type {
  CafeSettings,
  CafeTable,
  Category,
  Order,
  Product,
} from "@/lib/types";
import { formatIDR, isHappyHourActive, isImageSrc } from "@/lib/format";
import {
  AnimatedToast,
  LoadingOverlay,
  type ToastNotice,
} from "./FeedbackUI";

interface SelfOrderClientProps {
  table: CafeTable;
  settings: CafeSettings;
  categories: Category[];
  products: Product[];
  initialOrder: Order | null;
}

export default function SelfOrderClient({
  table,
  settings,
  categories,
  products,
  initialOrder,
}: SelfOrderClientProps) {
  const [selectedCat, setSelectedCat] = useState("all");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<
    Array<{ localId: string; product: Product; qty: number; notes: string }>
  >([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(initialOrder);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [modalQty, setModalQty] = useState(1);
  const [noteText, setNoteText] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [qrisPreviewOpen, setQrisPreviewOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function showSuccess(msg: string) {
    setMessage(msg);
    setNotice({ id: Date.now(), title: "Berhasil!", message: msg, type: "success" });
    setTimeout(() => {
      setMessage("");
      setNotice(null);
    }, 4000);
  }

  const happyHourNow =
    settings.happy_hour_enabled &&
    isHappyHourActive(settings.happy_hour_start, settings.happy_hour_end);

  function openProductModal(product: Product) {
    setSelectedProduct(product);
    setModalQty(1);
    setNoteText("");
  }

  function addItem(product: Product, qty: number, notes = "") {
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) => i.product.id === product.id && i.notes === notes
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + qty };
        return next;
      }
      return [
        ...prev,
        {
          localId: `${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          product,
          qty,
          notes,
        },
      ];
    });
  }

  async function handleCallWaiter() {
    setSubmitting(true);
    try {
      await fetch("/api/tables", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "call_service",
          table_id: table.id,
          service_note: `Meja ${table.name} memanggil pelayan dari QR`,
        }),
      });
      showSuccess("Panggilan dikirim! Barista atau pelayan segera ke meja Anda.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitOrder(payImmediately: boolean) {
    if (cart.length === 0 && !activeOrder) return;
    setSubmitting(true);
    try {
      let currentOrder = activeOrder;
      if (cart.length > 0) {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            order_id: activeOrder?.id || null,
            table_id: table.id,
            order_type: "dine_in",
            source: "self_order",
            items: cart.map((c) => ({
              product_id: c.product.id,
              product_name: c.product.name,
              station: c.product.station,
              qty: c.qty,
              unit_price: c.product.price,
              notes: c.notes || null,
            })),
          }),
        });
        const json = await res.json();
        if (res.ok) {
          currentOrder = json.order;
          setActiveOrder(currentOrder);
          setCart([]);
        }
      }

      if (payImmediately && currentOrder) {
        const remaining = Math.max(0, currentOrder.total - currentOrder.paid_amount);
        const payRes = await fetch(`/api/orders/${currentOrder.id}/pay`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            method: "qris",
            amount: remaining,
            tip_amount: 0,
            split_label: "Self-Order QRIS",
            mark_full: true,
          }),
        });
        if (payRes.ok) {
          setActiveOrder(null);
          setCartOpen(false);
          setQrisPreviewOpen(false);
          showSuccess("Pembayaran QRIS berhasil! Pesanan Anda sedang diracik di Bar/Dapur.");
          return;
        }
      }

      setCartOpen(false);
      showSuccess("Pesanan dikirim ke Bar & Dapur! Silakan nikmati waktu Anda.");
    } finally {
      setSubmitting(false);
    }
  }

  const cartSubtotal = cart.reduce((s, c) => s + c.qty * c.product.price, 0);
  const cartTax = Math.round((cartSubtotal * settings.dine_in_tax_rate) / 100);
  const cartService = Math.round((cartSubtotal * settings.dine_in_service_rate) / 100);
  const cartTotal = cartSubtotal + cartTax + cartService;
  const totalQty = cart.reduce((s, c) => s + c.qty, 0);
  const activeRemaining = activeOrder
    ? Math.max(0, activeOrder.total - activeOrder.paid_amount)
    : 0;
  const combinedTotal = cartTotal + activeRemaining;

  const qtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.product.id, (map.get(item.product.id) || 0) + item.qty);
    }
    return map;
  }, [cart]);

  const visibleProducts = products.filter((p) => {
    const matchAvailable = p.available;
    const matchCat = selectedCat === "all" || p.category_id === selectedCat;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.description || "").toLowerCase().includes(q) ||
      (p.combo_items || "").toLowerCase().includes(q);
    return matchAvailable && matchCat && matchSearch;
  });

  const kdsStatusBadge = (status: string) => {
    if (status === "ready") return { label: "Siap Saji", cls: "bg-emerald-100 text-emerald-800" };
    if (status === "preparing") return { label: "Sedang Dibuat", cls: "bg-blue-100 text-blue-800" };
    if (status === "served") return { label: "Disajikan", cls: "bg-gray-100 text-gray-700" };
    return { label: "Antrian", cls: "bg-amber-100 text-amber-800" };
  };

  return (
    <div className="min-h-screen bg-[#F6F4F2] text-gray-900 pb-28">
      <AnimatedToast notice={notice} onClose={() => setNotice(null)} />
      <LoadingOverlay show={submitting} label="Memproses pesanan Anda..." />
      {/* Cafe PRO Hero Banner */}
      <header className="bg-gradient-to-br from-[#2A1925] via-[#4C2C43] to-[#0E4D52] text-white shadow-xl">
        <div className="max-w-3xl mx-auto px-4 pt-5 pb-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur border border-white/20 flex items-center justify-center overflow-hidden shrink-0 shadow-lg">
                {settings.cafe_logo ? (
                  <img
                    src={settings.cafe_logo}
                    alt={settings.cafe_name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Coffee className="w-7 h-7 text-amber-300" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-300/30">
                    Self-Order Menu
                  </span>
                </div>
                <h1 className="font-extrabold text-lg sm:text-xl leading-tight truncate mt-1">
                  {settings.cafe_name}
                </h1>
                <p className="text-[11px] text-purple-100/80 flex items-center gap-1 truncate mt-0.5">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="truncate">{settings.cafe_address}</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCallWaiter}
              className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-95 text-gray-950 text-xs font-extrabold flex items-center gap-1.5 shadow-lg transition shrink-0"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Panggil Pelayan</span>
              <span className="sm:hidden">Pelayan</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-black/25 backdrop-blur-sm px-3.5 py-2.5 rounded-2xl border border-white/10 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-bold">Meja {table.name}</span>
              <span className="text-purple-200/80">• {table.seats} Kursi • Dine-In</span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-amber-200 font-semibold">
              <QrCode className="w-3.5 h-3.5" /> Pesan Langsung ke Bar/Dapur
            </span>
          </div>

          {happyHourNow && (
            <div className="bg-gradient-to-r from-pink-500/30 to-amber-500/30 border border-pink-300/30 rounded-xl px-3.5 py-2 flex items-center justify-between text-xs">
              <span className="font-bold flex items-center gap-1.5 text-amber-100">
                <Flame className="w-4 h-4 text-amber-300" />
                Happy Hour Berlangsung! Diskon {settings.happy_hour_discount}%
              </span>
              <span className="text-[11px] text-pink-100 font-mono">
                {settings.happy_hour_start}–{settings.happy_hour_end}
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Sticky Search & Category Filter */}
      <div className="sticky top-0 z-20 bg-[#F6F4F2]/95 backdrop-blur-md border-b border-gray-200/80 shadow-sm">
        <div className="max-w-3xl mx-auto px-4 py-3 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kopi favorit, pastry, atau paket kombo..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#714B67] shadow-sm"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedCat("all")}
              className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
                selectedCat === "all"
                  ? "bg-[#714B67] text-white shadow-sm"
                  : "bg-white border border-gray-200 text-gray-700 hover:bg-gray-50"
              }`}
            >
              Semua Menu ({products.filter((p) => p.available).length})
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCat(c.id)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
                  selectedCat === c.id
                    ? "bg-[#714B67] text-white shadow-sm"
                    : "bg-white border border-gray-200 text-gray-700 hover:bg-gray-50"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      <main className="max-w-3xl mx-auto p-4 space-y-4">
        {message && (
          <div className="bg-emerald-600 text-white px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-lg">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        {/* Active Table Order Tracker */}
        {activeOrder && (
          <div className="bg-white border-2 border-[#017E84]/30 rounded-2xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-teal-50 text-[#017E84] flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs font-extrabold text-gray-900">
                    Pesanan Aktif Meja {table.name}
                  </p>
                  <p className="text-[11px] font-mono text-gray-500">
                    {activeOrder.order_number}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-gray-500">Tagihan Berjalan</p>
                <p className="text-sm font-extrabold text-[#017E84]">
                  {formatIDR(activeRemaining)}
                </p>
              </div>
            </div>

            <div className="divide-y divide-gray-100 text-xs">
              {activeOrder.items.map((it) => {
                const st = kdsStatusBadge(it.kds_status);
                return (
                  <div key={it.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-bold text-gray-800">
                        {it.qty}x {it.product_name}
                      </span>
                      {it.notes && (
                        <p className="text-[11px] text-amber-700">* {it.notes}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${st.cls}`}>
                        {st.label}
                      </span>
                      <span className="font-semibold text-gray-700">
                        {formatIDR(it.qty * it.unit_price)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Cafe PRO Menu Grid */}
        {visibleProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-gray-400 text-sm space-y-2">
            <UtensilsCrossed className="w-8 h-8 mx-auto opacity-40" />
            <p>Menu tidak ditemukan untuk pencarian Anda.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {visibleProducts.map((p) => {
              const inCartCount = qtyByProduct.get(p.id) || 0;
              return (
                <div
                  key={p.id}
                  onClick={() => openProductModal(p)}
                  className="menu-touch-card group cursor-pointer bg-white rounded-2xl border border-gray-200/90 hover:border-[#714B67]/50 p-3.5 flex gap-3.5 shadow-sm"
                >
                  {/* Product Photo Frame */}
                  <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-gradient-to-br from-purple-50 to-amber-50 border border-gray-100 overflow-hidden flex items-center justify-center shrink-0">
                    {isImageSrc(p.image_emoji) ? (
                      <img
                        src={p.image_emoji}
                        alt={p.name}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                      />
                    ) : (
                      <span className="text-4xl transition-transform duration-200 group-hover:scale-110">
                        {p.image_emoji || "☕"}
                      </span>
                    )}

                    {p.is_combo && (
                      <span className="absolute top-1.5 left-1.5 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-md bg-blue-600 text-white shadow flex items-center gap-0.5">
                        <Gift className="w-2.5 h-2.5" /> Kombo
                      </span>
                    )}

                    {inCartCount > 0 && (
                      <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-[#017E84] text-white text-[10px] font-extrabold shadow">
                        {inCartCount}x
                      </span>
                    )}
                  </div>

                  {/* Product Details */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5 ${
                            p.station === "bar"
                              ? "bg-purple-100 text-purple-800"
                              : "bg-orange-100 text-orange-800"
                          }`}
                        >
                          {p.station === "bar" ? (
                            <Coffee className="w-2.5 h-2.5" />
                          ) : (
                            <ChefHat className="w-2.5 h-2.5" />
                          )}
                          {p.station === "bar" ? "Barista" : "Kitchen"}
                        </span>
                      </div>

                      <h3 className="font-extrabold text-sm text-gray-900 leading-snug line-clamp-1">
                        {p.name}
                      </h3>

                      {p.combo_items ? (
                        <p className="text-[11px] text-blue-700 font-medium line-clamp-2">
                          {p.combo_items}
                        </p>
                      ) : p.description ? (
                        <p className="text-[11px] text-gray-500 line-clamp-2 leading-relaxed">
                          {p.description}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <span className="font-extrabold text-sm text-[#714B67]">
                        {formatIDR(p.price)}
                      </span>
                      <span className="px-3 py-1 rounded-xl bg-[#714B67] group-hover:bg-[#5A3B52] group-hover:scale-105 transition-all duration-200 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-sm">
                        <Plus className="w-3 h-3 transition-transform duration-200 group-hover:rotate-90" /> Pesan
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <footer className="text-center text-[11px] text-gray-400 pt-4 pb-2">
          Aplikasi dibuat oleh <strong className="text-[#714B67]">qtechnology</strong>
        </footer>
      </main>

      {/* Bottom Floating Cart Bar */}
      {(totalQty > 0 || activeOrder) && (
        <div className="fixed bottom-3 inset-x-3 z-30">
          <div className="max-w-3xl mx-auto bg-[#2A1925] text-white rounded-2xl p-3.5 shadow-2xl border border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-400 text-gray-950 font-extrabold flex items-center justify-center shrink-0">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] text-purple-200">
                  {totalQty > 0
                    ? `${totalQty} item baru di keranjang`
                    : `Tagihan Meja ${table.name}`}
                </p>
                <p className="text-base font-extrabold text-white">
                  {formatIDR(combinedTotal)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setQrisPreviewOpen(false);
                setCartOpen(true);
              }}
              className="px-5 py-2.5 rounded-xl bg-[#017E84] hover:bg-[#016267] text-white text-xs sm:text-sm font-extrabold shadow-lg transition"
            >
              Lihat &amp; Bayar
            </button>
          </div>
        </div>
      )}

      {/* Product Detail & Modifier Bottom-Sheet Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-pop-in">
            {/* Hero Image Banner */}
            <div className="relative h-48 bg-gradient-to-br from-[#2A1925] to-[#0E4D52] flex items-center justify-center">
              {isImageSrc(selectedProduct.image_emoji) ? (
                <img
                  src={selectedProduct.image_emoji}
                  alt={selectedProduct.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-7xl">{selectedProduct.image_emoji || "☕"}</span>
              )}
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-extrabold text-lg text-gray-900">
                    {selectedProduct.name}
                  </h3>
                  <span className="font-extrabold text-base text-[#714B67] shrink-0">
                    {formatIDR(selectedProduct.price)}
                  </span>
                </div>
                {selectedProduct.description && (
                  <p className="text-xs text-gray-500 mt-1">
                    {selectedProduct.description}
                  </p>
                )}
                {selectedProduct.combo_items && (
                  <p className="text-xs text-blue-700 font-semibold mt-1">
                    Isi Kombo: {selectedProduct.combo_items}
                  </p>
                )}
              </div>

              {selectedProduct.modifiers.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-gray-700 mb-2">
                    Preferensi / Catatan Barista &amp; Dapur
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selectedProduct.modifiers.map((m) => {
                      const active = noteText.includes(m);
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            setNoteText((prev) =>
                              prev
                                ? prev.includes(m)
                                  ? prev
                                  : `${prev}, ${m}`
                                : m
                            )
                          }
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                            active
                              ? "bg-[#714B67] text-white border-[#714B67]"
                              : "bg-purple-50 text-[#714B67] border-purple-200 hover:bg-purple-100"
                          }`}
                        >
                          + {m}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Catatan khusus (cth: tidak terlalu manis)..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm"
              />

              <div className="flex items-center gap-3 pt-1">
                <div className="flex items-center gap-2 bg-gray-100 rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                    className="w-8 h-8 rounded-lg bg-white shadow-sm flex items-center justify-center font-bold"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-6 text-center font-extrabold text-sm">
                    {modalQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setModalQty((q) => q + 1)}
                    className="w-8 h-8 rounded-lg bg-white shadow-sm flex items-center justify-center font-bold"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    addItem(selectedProduct, modalQty, noteText);
                    setSelectedProduct(null);
                  }}
                  className="flex-1 py-3 rounded-xl bg-[#714B67] hover:bg-[#5A3B52] text-white font-extrabold text-xs sm:text-sm shadow-md"
                >
                  Tambah — {formatIDR(selectedProduct.price * modalQty)}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cart & Self-Pay Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl w-full max-w-md p-5 space-y-4 max-h-[88vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-extrabold text-base text-gray-900">
                  Ringkasan Pesanan • Meja {table.name}
                </h3>
                <p className="text-[11px] text-gray-500">
                  {settings.cafe_name}
                </p>
              </div>
              <button
                onClick={() => setCartOpen(false)}
                className="p-1.5 rounded-lg hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {cart.length === 0 && activeOrder && (
              <p className="text-xs text-gray-600 bg-teal-50 border border-teal-200 p-3 rounded-xl">
                Semua item sudah dikirim ke Bar/Dapur. Anda dapat melunasi tagihan meja sebesar{" "}
                <strong>{formatIDR(activeRemaining)}</strong> via QRIS di bawah.
              </p>
            )}

            <div className="space-y-2.5">
              {cart.map((c) => (
                <div
                  key={c.localId}
                  className="flex items-center justify-between gap-2 border-b border-gray-100 pb-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isImageSrc(c.product.image_emoji) ? (
                      <img
                        src={c.product.image_emoji}
                        alt={c.product.name}
                        className="w-10 h-10 rounded-lg object-cover shrink-0 border"
                      />
                    ) : (
                      <span className="text-xl shrink-0">{c.product.image_emoji}</span>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold truncate">
                        {c.product.name}
                      </p>
                      {c.notes && (
                        <p className="text-[11px] text-amber-700 truncate">* {c.notes}</p>
                      )}
                      <p className="text-[11px] text-gray-500">
                        {formatIDR(c.product.price)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev
                            .map((x) =>
                              x.localId === c.localId ? { ...x, qty: x.qty - 1 } : x
                            )
                            .filter((x) => x.qty > 0)
                        )
                      }
                      className="w-7 h-7 rounded-lg bg-gray-100 flex items-center justify-center"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-bold">{c.qty}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev.map((x) =>
                            x.localId === c.localId ? { ...x, qty: x.qty + 1 } : x
                          )
                        )
                      }
                      className="w-7 h-7 rounded-lg bg-gray-100 flex items-center justify-center"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {cart.length > 0 && (
              <div className="bg-gray-50 p-3.5 rounded-xl text-xs space-y-1.5 border border-gray-200">
                <div className="flex justify-between">
                  <span>Subtotal Item Baru</span>
                  <span>{formatIDR(cartSubtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Pajak Dine-In ({settings.dine_in_tax_rate}%)</span>
                  <span>{formatIDR(cartTax)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Biaya Layanan ({settings.dine_in_service_rate}%)</span>
                  <span>{formatIDR(cartService)}</span>
                </div>
                <div className="flex justify-between font-extrabold text-sm pt-1.5 border-t border-gray-200 text-[#714B67]">
                  <span>Total Baru</span>
                  <span>{formatIDR(cartTotal)}</span>
                </div>
              </div>
            )}

            {qrisPreviewOpen && (
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-center space-y-2">
                <p className="text-xs font-bold text-blue-900 flex items-center justify-center gap-1">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  Scan QRIS — {formatIDR(combinedTotal)}
                </p>
                <img
                  src={`/api/qr?url=${encodeURIComponent(
                    `QRIS-SELF-ORDER:${table.id}:${combinedTotal}`
                  )}`}
                  alt="QRIS"
                  className="w-40 h-40 mx-auto rounded-xl border bg-white p-1.5"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitOrder(true)}
                  className="w-full py-2.5 rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-bold text-xs"
                >
                  {submitting ? "Memproses..." : "Konfirmasi Sudah Bayar QRIS"}
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2">
              {cart.length > 0 && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitOrder(false)}
                  className="w-full py-3 rounded-xl bg-[#714B67] hover:bg-[#5A3B52] text-white font-bold text-sm"
                >
                  Kirim Pesanan (Bayar di Kasir)
                </button>
              )}
              {!qrisPreviewOpen && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setQrisPreviewOpen(true)}
                  className="w-full py-3 rounded-xl bg-[#017E84] hover:bg-[#016267] text-white font-bold text-sm"
                >
                  Bayar Mandiri via QRIS ({formatIDR(combinedTotal)})
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
