import { Coffee, Loader2 } from "lucide-react";

export default function Loading() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F5F7] p-6">
      <div className="bg-white rounded-3xl shadow-xl border border-gray-200 px-8 py-7 flex flex-col items-center gap-3 animate-pop-in">
        <div className="relative w-14 h-14 rounded-2xl bg-[#714B67] flex items-center justify-center shadow-lg">
          <Coffee className="w-7 h-7 text-amber-300" />
          <Loader2 className="w-16 h-16 text-[#017E84] animate-spin absolute -inset-1 opacity-75" />
        </div>
        <p className="text-sm font-extrabold text-gray-900 mt-1">
          Memuat Aplikasi Kasir...
        </p>
        <p className="text-xs text-gray-500">Menyiapkan data kafe &amp; menu</p>
      </div>
    </div>
  );
}
