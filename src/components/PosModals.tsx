"use client";

import { useState } from "react";
import {
  X,
  CreditCard,
  Banknote,
  QrCode,
  Gift,
  Users,
  CheckSquare,
  Printer,
  Sparkles,
} from "lucide-react";
import type { CafeSettings, Order, OrderItem, Payment } from "@/lib/types";
import { formatDateTime, formatIDR } from "@/lib/format";

interface PaymentModalProps {
  open: boolean;
  onClose: () => void;
  totalDue: number;
  orderNumber: string;
  tableName: string | null;
  orderType: "dine_in" | "takeaway";
  splitLabel?: string;
  itemSplits?: Array<{ item_id: string; qty: number }>;
  onConfirmPayment: (payload: {
    method: "cash" | "qris" | "card" | "gift_card";
    amount: number;
    tip_amount: number;
    cash_received?: number;
    gift_card_code?: string;
    split_label?: string;
    item_splits?: Array<{ item_id: string; qty: number }>;
  }) => Promise<void>;
}

export function PaymentModal({
  open,
  onClose,
  totalDue,
  orderNumber,
  tableName,
  orderType,
  splitLabel = "Full Payment",
  itemSplits,
  onConfirmPayment,
}: PaymentModalProps) {
  const [method, setMethod] = useState<"cash" | "qris" | "card" | "gift_card">("cash");
  const [tipMode, setTipMode] = useState<"0" | "5" | "10" | "15" | "custom">("0");
  const [customTip, setCustomTip] = useState("0");
  const [cashInput, setCashInput] = useState(String(totalDue));
  const [giftCardCode, setGiftCardCode] = useState("GC-CAFE-100K");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const tipAmount =
    tipMode === "custom"
      ? Math.max(0, Number(customTip) || 0)
      : Math.round((totalDue * Number(tipMode)) / 100);
  const grandTotal = totalDue + tipAmount;
  const cashReceived = Number(cashInput) || 0;
  const change = Math.max(0, cashReceived - grandTotal);

  const quickCashValues = [
    grandTotal,
    Math.ceil(grandTotal / 10000) * 10000,
    Math.ceil(grandTotal / 50000) * 50000,
    100000,
    200000,
  ].filter((v, idx, arr) => v >= grandTotal && arr.indexOf(v) === idx);

  async function handlePay() {
    setError("");
    if (method === "cash" && cashReceived < grandTotal) {
      setError("Uang tunai yang diterima kurang dari total tagihan");
      return;
    }
    setSubmitting(true);
    try {
      await onConfirmPayment({
        method,
        amount: totalDue,
        tip_amount: tipAmount,
        cash_received: method === "cash" ? cashReceived : undefined,
        gift_card_code: method === "gift_card" ? giftCardCode : undefined,
        split_label: splitLabel,
        item_splits: itemSplits,
      });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Pembayaran gagal");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="bg-[#714B67] text-white px-6 py-4 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-lg">Pembayaran — {orderNumber}</h3>
            <p className="text-xs text-purple-100">
              {tableName ? `Meja ${tableName}` : "Takeaway"} •{" "}
              {orderType === "dine_in" ? "Dine-In" : "Takeaway"} • {splitLabel}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500 font-medium">Tagihan + Tip</p>
              <p className="text-2xl font-extrabold text-[#714B67]">{formatIDR(grandTotal)}</p>
              {tipAmount > 0 && (
                <p className="text-xs text-emerald-700 mt-0.5">
                  Termasuk Tip {formatIDR(tipAmount)}
                </p>
              )}
            </div>
            <div className="text-right text-xs text-gray-500">
              <p>Tagihan Pokok</p>
              <p className="font-semibold text-gray-800">{formatIDR(totalDue)}</p>
            </div>
          </div>

          {/* Tip Section */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
              Uang Tip (Opsional)
            </label>
            <div className="grid grid-cols-5 gap-2">
              {(["0", "5", "10", "15", "custom"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setTipMode(mode);
                    const nextTip =
                      mode === "custom"
                        ? Number(customTip) || 0
                        : Math.round((totalDue * Number(mode)) / 100);
                    setCashInput(String(totalDue + nextTip));
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold border transition ${
                    tipMode === mode
                      ? "bg-[#017E84] text-white border-[#017E84]"
                      : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  {mode === "0" ? "Tanpa Tip" : mode === "custom" ? "Custom" : `${mode}%`}
                </button>
              ))}
            </div>
            {tipMode === "custom" && (
              <input
                type="number"
                min={0}
                value={customTip}
                onChange={(e) => setCustomTip(e.target.value)}
                placeholder="Nominal tip (Rp)"
                className="mt-2 w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
              />
            )}
          </div>

          {/* Method Selection */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
              Metode Pembayaran
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: "cash", label: "Tunai", icon: Banknote },
                { id: "qris", label: "QRIS", icon: QrCode },
                { id: "card", label: "Kartu", icon: CreditCard },
                { id: "gift_card", label: "Gift Card", icon: Gift },
              ].map((m) => {
                const Icon = m.icon;
                const active = method === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethod(m.id as typeof method)}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border text-xs font-semibold transition ${
                      active
                        ? "bg-purple-50 border-[#714B67] text-[#714B67] ring-1 ring-[#714B67]"
                        : "border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {method === "cash" && (
            <div className="space-y-3 bg-emerald-50/60 p-4 rounded-xl border border-emerald-200">
              <div className="flex items-center justify-between gap-3">
                <label className="text-xs font-semibold text-gray-700">Uang Diterima</label>
                <input
                  type="number"
                  value={cashInput}
                  onChange={(e) => setCashInput(e.target.value)}
                  className="w-44 text-right font-bold px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickCashValues.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setCashInput(String(v))}
                    className="px-2.5 py-1 rounded-md bg-white border border-emerald-300 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    {formatIDR(v)}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-emerald-200 text-sm">
                <span className="font-medium text-gray-600">Kembalian</span>
                <span className="font-bold text-emerald-700">{formatIDR(change)}</span>
              </div>
            </div>
          )}

          {method === "qris" && (
            <div className="bg-blue-50/70 p-4 rounded-xl border border-blue-200 text-center space-y-2">
              <p className="text-xs font-semibold text-blue-900">
                Scan QRIS Dinamis — {formatIDR(grandTotal)}
              </p>
              <img
                src={`/api/qr?url=${encodeURIComponent(`QRIS-PAY:${orderNumber}:${grandTotal}`)}`}
                alt="QRIS"
                className="w-36 h-36 mx-auto rounded-lg border bg-white p-1.5"
              />
              <p className="text-[11px] text-blue-700">
                Klik Konfirmasi Pembayaran setelah dana masuk
              </p>
            </div>
          )}

          {method === "gift_card" && (
            <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 space-y-2">
              <label className="block text-xs font-semibold text-amber-900">
                Kode Kartu Hadiah (Gift Card)
              </label>
              <input
                type="text"
                value={giftCardCode}
                onChange={(e) => setGiftCardCode(e.target.value.toUpperCase())}
                placeholder="Contoh: GC-CAFE-100K"
                className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-sm font-mono uppercase"
              />
              <p className="text-[11px] text-amber-800">
                Demo tersedia: <code>GC-CAFE-100K</code>, <code>GC-VIP-250K</code>
              </p>
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-xs font-medium">
              {error}
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-gray-50 border-t flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-100"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handlePay}
            className="px-5 py-2.5 rounded-xl bg-[#017E84] hover:bg-[#016267] text-white text-sm font-bold shadow-sm disabled:opacity-60"
          >
            {submitting ? "Memproses..." : `Validasi Bayar ${formatIDR(grandTotal)}`}
          </button>
        </div>
      </div>
    </div>
  );
}

interface SplitBillModalProps {
  open: boolean;
  onClose: () => void;
  order: Order;
  onProceedSplitPayment: (payload: {
    amount: number;
    splitLabel: string;
    itemSplits?: Array<{ item_id: string; qty: number }>;
  }) => void;
}

export function SplitBillModal({
  open,
  onClose,
  order,
  onProceedSplitPayment,
}: SplitBillModalProps) {
  const [tab, setTab] = useState<"items" | "equal">("items");
  const [guestCount, setGuestCount] = useState(2);
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>({});

  if (!open) return null;

  const remainingDue = Math.max(0, order.total - order.paid_amount);
  const unpaidItems = order.items.filter((i) => i.qty - i.paid_qty > 0);

  // Proportional tax/service ratio on remaining items
  const rawSelectedSubtotal = unpaidItems.reduce((sum, item) => {
    const q = selectedQty[item.id] || 0;
    return sum + q * item.unit_price;
  }, 0);

  const unpaidSubtotal = unpaidItems.reduce(
    (sum, item) => sum + (item.qty - item.paid_qty) * item.unit_price,
    0
  );
  const selectedShareAmount =
    unpaidSubtotal > 0
      ? Math.round((rawSelectedSubtotal / unpaidSubtotal) * remainingDue)
      : 0;

  const equalShareAmount = Math.ceil(remainingDue / Math.max(2, guestCount));

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="bg-[#714B67] text-white px-6 py-4 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-lg">Pisah Tagihan (Split Bill)</h3>
            <p className="text-xs text-purple-100">
              Sisa tagihan: {formatIDR(remainingDue)}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-2 bg-gray-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setTab("items")}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition ${
                tab === "items" ? "bg-white text-[#714B67] shadow-sm" : "text-gray-600"
              }`}
            >
              <CheckSquare className="w-4 h-4" /> Pilih per Item
            </button>
            <button
              type="button"
              onClick={() => setTab("equal")}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition ${
                tab === "equal" ? "bg-white text-[#714B67] shadow-sm" : "text-gray-600"
              }`}
            >
              <Users className="w-4 h-4" /> Bagi Rata (Per Orang)
            </button>
          </div>

          {tab === "items" ? (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {unpaidItems.map((item: OrderItem) => {
                const avail = item.qty - item.paid_qty;
                const picked = selectedQty[item.id] || 0;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3 rounded-xl border border-gray-200"
                  >
                    <div>
                      <p className="text-sm font-semibold text-gray-800">{item.product_name}</p>
                      <p className="text-xs text-gray-500">
                        {formatIDR(item.unit_price)} • Belum bayar: {avail}x
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedQty((prev) => ({
                            ...prev,
                            [item.id]: Math.max(0, (prev[item.id] || 0) - 1),
                          }))
                        }
                        className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 font-bold"
                      >
                        -
                      </button>
                      <span className="w-6 text-center text-sm font-bold">{picked}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedQty((prev) => ({
                            ...prev,
                            [item.id]: Math.min(avail, (prev[item.id] || 0) + 1),
                          }))
                        }
                        className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 font-bold"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}

              <div className="bg-purple-50 border border-purple-200 rounded-xl p-3 flex items-center justify-between text-sm">
                <span className="font-medium text-purple-900">
                  Total Split Item (+ Pajak/Layanan proporsional)
                </span>
                <span className="font-extrabold text-[#714B67]">
                  {formatIDR(selectedShareAmount)}
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-gray-50 p-4 rounded-xl border">
                <span className="text-sm font-semibold text-gray-700">Jumlah Orang / Tamu</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setGuestCount((g) => Math.max(2, g - 1))}
                    className="w-8 h-8 rounded-lg bg-white border font-bold"
                  >
                    -
                  </button>
                  <span className="font-extrabold text-lg w-6 text-center">{guestCount}</span>
                  <button
                    type="button"
                    onClick={() => setGuestCount((g) => Math.min(12, g + 1))}
                    className="w-8 h-8 rounded-lg bg-white border font-bold"
                  >
                    +
                  </button>
                </div>
              </div>
              <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 text-center">
                <p className="text-xs text-teal-800 font-medium">Tagihan per Orang (1/{guestCount})</p>
                <p className="text-2xl font-extrabold text-[#017E84] mt-1">
                  {formatIDR(equalShareAmount)}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-gray-50 border-t flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-gray-300 text-sm font-semibold text-gray-700"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={tab === "items" && selectedShareAmount <= 0}
            onClick={() => {
              if (tab === "items") {
                const itemSplits = Object.entries(selectedQty)
                  .filter(([, q]) => q > 0)
                  .map(([item_id, qty]) => ({ item_id, qty }));
                onProceedSplitPayment({
                  amount: selectedShareAmount,
                  splitLabel: "Split per Item",
                  itemSplits,
                });
              } else {
                onProceedSplitPayment({
                  amount: Math.min(remainingDue, equalShareAmount),
                  splitLabel: `Split 1/${guestCount} Orang`,
                });
              }
            }}
            className="px-5 py-2 rounded-xl bg-[#714B67] hover:bg-[#5A3B52] text-white text-sm font-bold disabled:opacity-50"
          >
            Lanjut Bayar Bagian Ini
          </button>
        </div>
      </div>
    </div>
  );
}

export function ReceiptPreview({
  order,
  settings,
}: {
  order: Order;
  settings: CafeSettings;
}) {
  const paper = settings.receipt_paper_size || "80mm";
  const template = settings.receipt_template || "classic";

  const widthClass =
    paper === "58mm"
      ? "max-w-[235px] p-3.5 text-[11px]"
      : paper === "a4"
      ? "max-w-[540px] p-7 text-xs"
      : "max-w-[320px] p-5 text-xs";

  const isModern = template === "modern";
  const isElegant = template === "elegant";

  return (
    <div
      className={`mx-auto bg-white text-gray-800 space-y-3 ${widthClass} ${
        isModern
          ? "font-sans rounded-xl border border-gray-200"
          : isElegant
          ? "font-sans rounded-xl border-2 border-[#714B67]/30"
          : "font-mono"
      }`}
    >
      {/* Header */}
      <div
        className={`text-center pb-3 ${
          isModern
            ? "bg-[#714B67] text-white -mx-4 -mt-4 px-4 py-4 rounded-t-xl mb-3"
            : isElegant
            ? "border-b-2 border-[#714B67]/25"
            : "border-b border-dashed border-gray-300"
        }`}
      >
        {settings.receipt_show_logo && settings.cafe_logo && (
          <img
            src={settings.cafe_logo}
            alt={settings.cafe_name}
            className="w-12 h-12 rounded-xl object-cover mx-auto mb-2 border border-white/20 bg-white"
          />
        )}
        <p
          className={`font-bold ${
            paper === "58mm" ? "text-sm" : "text-base"
          } font-sans`}
        >
          {settings.cafe_name}
        </p>
        <p
          className={`text-[10px] ${
            isModern ? "text-purple-100" : "text-gray-500"
          }`}
        >
          {settings.cafe_address}
        </p>
        <p
          className={`text-[10px] ${
            isModern ? "text-purple-100" : "text-gray-500"
          }`}
        >
          Telp: {settings.cafe_phone}
        </p>
        {settings.receipt_header && (
          <p
            className={`text-[10px] mt-1 font-semibold ${
              isModern ? "text-amber-200" : "text-[#714B67]"
            }`}
          >
            {settings.receipt_header}
          </p>
        )}
      </div>

      {/* Order Meta */}
      <div className="space-y-1 text-[11px]">
        <div className="flex justify-between">
          <span className="text-gray-500">No. Struk:</span>
          <span className="font-bold">{order.order_number}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-500">Waktu:</span>
          <span>{formatDateTime(order.updated_at)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-500">Tipe / Meja:</span>
          <span>
            {order.order_type === "dine_in" ? "Dine-In" : "Takeaway"}
            {order.table_name ? ` (Meja ${order.table_name})` : ""}
          </span>
        </div>
        {order.member_name && (
          <div className="flex justify-between">
            <span className="text-gray-500">Member:</span>
            <span className="font-semibold">{order.member_name}</span>
          </div>
        )}
      </div>

      {/* Items */}
      <div
        className={`py-2.5 space-y-1.5 ${
          isModern || isElegant
            ? "border-t border-b border-gray-200"
            : "border-t border-b border-dashed border-gray-300"
        }`}
      >
        {order.items.map((it) => (
          <div key={it.id}>
            <div className="flex justify-between gap-2">
              <span className="font-semibold">
                {it.qty}x {it.product_name}
              </span>
              <span className="shrink-0">
                {formatIDR(it.qty * it.unit_price)}
              </span>
            </div>
            {it.notes && (
              <p className="text-[10px] text-gray-500 pl-3">* {it.notes}</p>
            )}
          </div>
        ))}
      </div>

      {/* Totals */}
      <div
        className={`space-y-1 ${
          isElegant ? "bg-purple-50/70 p-2.5 rounded-lg" : ""
        }`}
      >
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>{formatIDR(order.subtotal)}</span>
        </div>
        {order.discount_amount > 0 && (
          <div className="flex justify-between text-emerald-700">
            <span>Diskon/Promo</span>
            <span>-{formatIDR(order.discount_amount)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span>Pajak ({order.tax_rate}%)</span>
          <span>{formatIDR(order.tax_amount)}</span>
        </div>
        {order.service_amount > 0 && (
          <div className="flex justify-between">
            <span>Biaya Layanan ({order.service_rate}%)</span>
            <span>{formatIDR(order.service_amount)}</span>
          </div>
        )}
        {order.tip_amount > 0 && (
          <div className="flex justify-between">
            <span>Tip</span>
            <span>{formatIDR(order.tip_amount)}</span>
          </div>
        )}
        <div
          className={`flex justify-between font-bold text-sm pt-1.5 ${
            isModern || isElegant
              ? "border-t border-gray-300 text-[#714B67]"
              : "border-t border-dashed border-gray-300"
          }`}
        >
          <span>TOTAL</span>
          <span>{formatIDR(order.total + order.tip_amount)}</span>
        </div>
      </div>

      {order.payments.length > 0 && (
        <div
          className={`pt-2 space-y-1 text-[11px] ${
            isModern || isElegant
              ? "border-t border-gray-200"
              : "border-t border-dashed border-gray-300"
          }`}
        >
          <p className="font-bold">Rincian Pembayaran:</p>
          {order.payments.map((p: Payment) => (
            <div key={p.id} className="flex justify-between">
              <span>
                {p.method.toUpperCase()} ({p.split_label || "Bayar"})
              </span>
              <span>{formatIDR(p.amount + p.tip_amount)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="text-center text-[11px] text-gray-500 pt-2 space-y-0.5">
        <p className="font-semibold text-gray-700">
          {settings.receipt_footer || "Terima kasih telah berkunjung!"}
        </p>
        <p className="text-[9px] text-gray-400">
          Ukuran: {paper.toUpperCase()} • Template:{" "}
          {template === "modern"
            ? "Modern"
            : template === "elegant"
            ? "Cafe Elegant"
            : "Klasik Thermal"}
        </p>
      </div>
    </div>
  );
}

interface ReceiptModalProps {
  order: Order | null;
  settings: CafeSettings;
  onClose: () => void;
}

export function ReceiptModal({ order, settings, onClose }: ReceiptModalProps) {
  if (!order) return null;

  const modalMaxWidth =
    settings.receipt_paper_size === "a4"
      ? "max-w-2xl"
      : settings.receipt_paper_size === "58mm"
      ? "max-w-xs"
      : "max-w-sm";

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className={`bg-white rounded-2xl shadow-2xl w-full ${modalMaxWidth} overflow-hidden`}
      >
        <div className="no-print bg-gray-900 text-white px-5 py-3 flex items-center justify-between">
          <span className="font-semibold text-sm flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" /> Struk (
            {(settings.receipt_paper_size || "80mm").toUpperCase()})
          </span>
          <button onClick={onClose} className="p-1 rounded hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 max-h-[75vh] overflow-y-auto bg-gray-50">
          <ReceiptPreview order={order} settings={settings} />
        </div>

        <div className="no-print px-5 py-3 bg-white border-t flex gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 bg-[#714B67] hover:bg-[#5A3B52] text-white py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> Cetak Struk
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
