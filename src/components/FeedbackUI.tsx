"use client";

import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";

export interface ToastNotice {
  id: number;
  title?: string;
  message: string;
  type?: "success" | "error";
}

export function AnimatedToast({
  notice,
  onClose,
}: {
  notice: ToastNotice | null;
  onClose: () => void;
}) {
  if (!notice) return null;
  const isError = notice.type === "error";

  return (
    <div
      key={notice.id}
      className="fixed top-5 right-5 z-[70] max-w-sm w-[calc(100vw-2.5rem)] animate-pop-in"
    >
      <div
        className={`relative overflow-hidden rounded-2xl shadow-2xl border p-4 flex items-start gap-3 backdrop-blur-md ${
          isError
            ? "bg-red-950/95 border-red-400/40 text-white"
            : "bg-emerald-950/95 border-emerald-400/40 text-white"
        }`}
      >
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            isError ? "bg-red-500/25" : "bg-emerald-500/25"
          }`}
        >
          {isError ? (
            <AlertCircle className="w-5 h-5 text-red-300 animate-bounce" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-300 animate-bounce" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
            {notice.title || (isError ? "Terjadi Kesalahan" : "Berhasil Disimpan")}
          </p>
          <p className="text-sm font-semibold text-white mt-0.5 leading-snug">
            {notice.message}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-white/10 text-white/70 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>

        <div
          className={`absolute bottom-0 left-0 h-1 animate-shrink-bar ${
            isError ? "bg-red-400" : "bg-emerald-400"
          }`}
        />
      </div>
    </div>
  );
}

export function LoadingOverlay({
  show,
  label = "Memproses data...",
}: {
  show: boolean;
  label?: string;
}) {
  if (!show) return null;

  return (
    <div className="fixed inset-0 z-[65] bg-black/30 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="animate-pop-in bg-white rounded-2xl shadow-2xl border border-purple-100 px-6 py-5 flex items-center gap-4">
        <div className="relative w-10 h-10 flex items-center justify-center">
          <span className="absolute inset-0 rounded-full bg-[#714B67]/20 animate-ping" />
          <Loader2 className="w-7 h-7 text-[#714B67] animate-spin relative z-10" />
        </div>
        <div>
          <p className="text-sm font-extrabold text-gray-900">{label}</p>
          <p className="text-[11px] text-gray-500">Mohon tunggu sebentar...</p>
        </div>
      </div>
    </div>
  );
}
