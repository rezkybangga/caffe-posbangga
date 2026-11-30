"use client";

import { useState } from "react";
import {
  BellRing,
  CheckCircle2,
  Coffee,
  Minus,
  Plus,
  QrCode,
  ShoppingCart,
  X,
} from "lucide-react";
import type {
  CafeSettings,
  CafeTable,
  Category,
  Order,
  Product,
} from "@/lib/types";
import { formatIDR } from "@/lib/format";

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
  const [cart, setCart] = useState<
    Array<{ localId: string; product: Product; qty: number; notes: string }>
  >([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(initialOrder);
  const [noteModal, setNoteModal] = useState<Product | null>(null);
  const [noteText, setNoteText] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function addItem(product: Product, notes = "") {
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) => i.product.id === product.id && i.notes === notes
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [
        ...prev,
        {
          localId: `${product.id}-${Date.now()}`,
          product,
          qty: 1,
          notes,
        },
      ];
    });
  }

  async function handleCallWaiter() {
    await fetch("/api/tables", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "call_service",
        table_id: table.id,
        service_note: `Meja ${table.name} memanggil pelayan dari QR`,
      }),
    });
    setMessage("Panggilan dikirim! Pelayan akan segera ke meja Anda.");
    setTimeout(() => setMessage(""), 4000);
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
          setMessage("Pembayaran QRIS berhasil! Pesanan sedang dibuat di Bar/Dapur.");
          return;
        }
      }

      setCartOpen(false);
      setMessage("Pesanan dikirim ke Bar & Dapur! Anda bisa bayar di kasir atau lewat QRIS.");
    } finally {
      setSubmitting(false);
    }
  }

  const cartSubtotal = cart.reduce((s, c) => s + c.qty * c.product.price, 0);
  const cartTax = Math.round((cartSubtotal * settings.dine_in_tax_rate) / 100);
  const cartService = Math.round((cartSubtotal * settings.dine_in_service_rate) / 100);
  const cartTotal = cartSubtotal + cartTax + cartService;
  const totalQty = cart.reduce((s, c) => s + c.qty, 0);

  const visibleProducts = products.filter(
    (p) => p.available && (selectedCat === "all" || p.category_id === selectedCat)
  );

  return (
    <div className="min-h-screen bg-[#F8F9FA] pb-24">
      {/* Header */}
      <header className="bg-[#714B67] text-white sticky top-0 z-30 shadow-md">
        <div className="max-w-2xl mx-auto px-4 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <Coffee className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h1 className="font-bold text-base leading-tight">{settings.cafe_name}</h1>
              <p className="text-xs text-purple-100 flex items-center gap-1">
                <QrCode className="w-3 h-3" /> Self-Order • Meja {table.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCallWaiter}
            className="px-3 py-1.5 rounded-xl bg-amber-400 text-gray-950 text-xs font-bold flex items-center gap-1.5 shadow"
          >
            <BellRing className="w-3.5 h-3.5" /> Panggil Pelayan
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4 space-y-4">
        {message && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        {activeOrder && (
          <div className="bg-teal-50 border border-teal-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#017E84]">
                Pesanan Aktif Meja {table.name} ({activeOrder.order_number})
              </span>
              <span className="text-sm font-extrabold text-[#017E84]">
                {formatIDR(activeOrder.total - activeOrder.paid_amount)}
              </span>
            </div>
            <div className="text-xs text-teal-900 space-y-1">
              {activeOrder.items.map((it) => (
                <div key={it.id} className="flex justify-between">
                  <span>
                    {it.qty}x {it.product_name}{" "}
                    <span className="text-[10px] uppercase bg-white px-1.5 py-0.5 rounded">
                      {it.kds_status}
                    </span>
                  </span>
                  <span>{formatIDR(it.qty * it.unit_price)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Categories */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCat("all")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${
              selectedCat === "all"
                ? "bg-[#714B67] text-white"
                : "bg-white border text-gray-700"
            }`}
          >
            Semua Menu
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCat(c.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${
                selectedCat === c.id
                  ? "bg-[#714B67] text-white"
                  : "bg-white border text-gray-700"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {/* Product List */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visibleProducts.map((p) => (
            <div
              key={p.id}
              className="bg-white rounded-2xl border border-gray-200 p-4 flex justify-between gap-3 shadow-sm"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{p.image_emoji}</span>
                  <h3 className="font-bold text-sm text-gray-900">{p.name}</h3>
                </div>
                {p.description && (
                  <p className="text-xs text-gray-500 line-clamp-2">{p.description}</p>
                )}
                <p className="font-extrabold text-sm text-[#714B67] pt-1">
                  {formatIDR(p.price)}
                </p>
              </div>
              <div className="flex flex-col justify-end gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setNoteText("");
                    setNoteModal(p);
                  }}
                  className="px-3 py-2 rounded-xl bg-[#714B67] text-white text-xs font-bold"
                >
                  + Pesan
                </button>
              </div>
            </div>
          ))}
        </div>
      </main>

      {/* Bottom Floating Cart Bar */}
      {(totalQty > 0 || activeOrder) && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-gray-200 p-3 shadow-2xl">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-gray-500">
                {totalQty > 0 ? `${totalQty} item baru di keranjang` : "Tagihan Meja Aktif"}
              </p>
              <p className="text-base font-extrabold text-[#714B67]">
                {formatIDR(
                  cartTotal + (activeOrder ? activeOrder.total - activeOrder.paid_amount : 0)
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="px-5 py-3 rounded-xl bg-[#017E84] text-white text-sm font-bold flex items-center gap-2"
            >
              <ShoppingCart className="w-4 h-4" /> Lihat & Bayar
            </button>
          </div>
        </div>
      )}

      {/* Modifier Modal */}
      {noteModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">
                {noteModal.image_emoji} {noteModal.name}
              </h3>
              <button onClick={() => setNoteModal(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {noteModal.modifiers.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    setNoteText((prev) =>
                      prev ? (prev.includes(m) ? prev : `${prev}, ${m}`) : m
                    )
                  }
                  className="px-3 py-1 rounded-full text-xs font-semibold bg-purple-50 text-[#714B67] border border-purple-200"
                >
                  + {m}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Catatan tambahan (opsional)..."
              className="w-full px-3.5 py-2.5 rounded-xl border text-sm"
            />
            <button
              type="button"
              onClick={() => {
                addItem(noteModal, noteText);
                setNoteModal(null);
              }}
              className="w-full py-3 rounded-xl bg-[#714B67] text-white font-bold text-sm"
            >
              Tambahkan ke Keranjang — {formatIDR(noteModal.price)}
            </button>
          </div>
        </div>
      )}

      {/* Cart & Self-Pay Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Ringkasan Pesanan Meja {table.name}</h3>
              <button onClick={() => setCartOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {cart.map((c) => (
              <div key={c.localId} className="flex items-center justify-between border-b pb-2">
                <div>
                  <p className="text-sm font-bold">{c.product.name}</p>
                  {c.notes && <p className="text-xs text-amber-700">* {c.notes}</p>}
                  <p className="text-xs text-gray-500">{formatIDR(c.product.price)}</p>
                </div>
                <div className="flex items-center gap-2">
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
                  <span className="text-sm font-bold">{c.qty}</span>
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

            {cart.length > 0 && (
              <div className="bg-gray-50 p-3 rounded-xl text-xs space-y-1">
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
                <div className="flex justify-between font-bold text-sm pt-1 border-t">
                  <span>Total Baru</span>
                  <span>{formatIDR(cartTotal)}</span>
                </div>
              </div>
            )}

          <div className="grid grid-cols-1 gap-2">
              {cart.length > 0 && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitOrder(false)}
                  className="w-full py-3 rounded-xl bg-[#714B67] text-white font-bold text-sm"
                >
                  Kirim Pesanan (Bayar di Kasir)
                </button>
              )}
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmitOrder(true)}
                className="w-full py-3 rounded-xl bg-[#017E84] text-white font-bold text-sm"
              >
                Kirim &amp; Bayar Mandiri via QRIS
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="text-center text-[11px] text-gray-400 py-4">
        Aplikasi dibuat oleh <strong className="text-[#714B67]">qtechnology</strong>
      </footer>
    </div>
  );
}
