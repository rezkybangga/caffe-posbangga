"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Coffee, Loader2, Lock, User, ArrowRight, QrCode, ShieldCheck } from "lucide-react";
import Link from "next/link";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [brand, setBrand] = useState({
    title: "Kopi Nusantara POS",
    subtitle: "Odoo-Style Cafe Cashier, KDS & Admin Suite",
    logo: "",
  });

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.settings) {
          setBrand({
            title: data.settings.sidebar_title || "Kopi Nusantara POS",
            subtitle:
              data.settings.sidebar_subtitle ||
              "Odoo-Style Cafe Cashier, KDS & Admin Suite",
            logo: data.settings.cafe_logo || "",
          });
        }
      })
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login gagal");
        setLoading(false);
        return;
      }
      router.push(data.user?.role === "admin" ? "/admin" : "/pos");
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#2d1b2e] via-[#4a2e46] to-[#015257] p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-white/10">
        <div className="bg-[#714B67] px-8 py-7 text-white">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center overflow-hidden shrink-0">
              {brand.logo ? (
                <img
                  src={brand.logo}
                  alt={brand.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Coffee className="w-7 h-7 text-amber-300" />
              )}
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">{brand.title}</h1>
              <p className="text-xs text-purple-100/90">{brand.subtitle}</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-5">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">
              Username
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#714B67] focus:border-transparent text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password..."
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-300 focus:outline-none focus:ring-2 focus:ring-[#714B67] focus:border-transparent text-sm"
              />
            </div>
          </div>

          {error && (
            <div className="bg-red-50 text-red-700 border border-red-200 px-4 py-2.5 rounded-xl text-sm font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-touch w-full bg-[#714B67] hover:bg-[#5A3B52] disabled:opacity-70 text-white font-semibold py-3 rounded-xl flex items-center justify-center gap-2 shadow-md"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Memverifikasi...
              </>
            ) : (
              <>
                Masuk ke Sistem POS <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5 text-xs text-gray-600 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-gray-800">
              <ShieldCheck className="w-4 h-4 text-[#017E84]" />
              Akun Default Tersedia:
            </div>
            <div className="flex items-center justify-between">
              <span>
                Admin: <code className="font-mono bg-white px-1.5 py-0.5 rounded border">admin</code> /{" "}
                <code className="font-mono bg-white px-1.5 py-0.5 rounded border">qwerty</code>
              </span>
              <button
                type="button"
                onClick={() => {
                  setUsername("admin");
                  setPassword("qwerty");
                }}
                className="text-[#017E84] font-semibold hover:underline"
              >
                Isi Otomatis
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span>
                Kasir: <code className="font-mono bg-white px-1.5 py-0.5 rounded border">kasir</code> /{" "}
                <code className="font-mono bg-white px-1.5 py-0.5 rounded border">kasir123</code>
              </span>
              <button
                type="button"
                onClick={() => {
                  setUsername("kasir");
                  setPassword("kasir123");
                }}
                className="text-[#017E84] font-semibold hover:underline"
              >
                Isi Otomatis
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
            <span>Simulasi Pelanggan Meja T01:</span>
            <Link
              href="/order/tbl-1"
              className="inline-flex items-center gap-1 text-[#714B67] font-semibold hover:underline"
            >
              <QrCode className="w-3.5 h-3.5" /> Buka Self-Order QR
            </Link>
          </div>

          <p className="text-center text-[11px] text-gray-400 pt-1">
            Aplikasi dibuat oleh <strong className="text-[#714B67]">qtechnology</strong>
          </p>
        </form>
      </div>
    </div>
  );
}
