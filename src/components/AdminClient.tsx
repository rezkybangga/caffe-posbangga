"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Coffee,
  Gift,
  Image as ImageIcon,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Printer,
  QrCode,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import SidebarNav, { type AdminTabId } from "./SidebarNav";
import { ReceiptModal, ReceiptPreview } from "./PosModals";
import { AppFooter, SystemTopBar } from "./SystemTopBar";
import {
  AnimatedToast,
  LoadingOverlay,
  type ToastNotice,
} from "./FeedbackUI";
import type {
  AppUser,
  CafeSettings,
  CafeTable,
  Category,
  Floor,
  GiftCard,
  Member,
  Order,
  Product,
  Promo,
  SessionUser,
  UserRole,
} from "@/lib/types";
import { formatDateTime, formatIDR, isImageSrc } from "@/lib/format";

interface AnalyticsPayload {
  kpis: {
    totalRevenue: number;
    totalOrders: number;
    openOrdersCount: number;
    avgTicket: number;
    totalTips: number;
    totalTax: number;
    totalService: number;
  };
  topProducts: Array<{
    product_name: string;
    station: string;
    total_qty: number;
    total_rev: number;
  }>;
  paymentByMethod: Array<{
    method: string;
    count: number;
    total: number;
  }>;
  recentOrders: Order[];
  dbMode: {
    url: string;
    isEphemeralVercel: boolean;
    isTurso: boolean;
  };
}

interface AdminClientProps {
  user: SessionUser;
  initialTab?: AdminTabId;
  initialBootstrap: {
    settings: CafeSettings;
    floors: Floor[];
    tables: CafeTable[];
    categories: Category[];
    products: Product[];
    members: Member[];
    promos: Promo[];
    giftCards: GiftCard[];
  };
  initialUsers: AppUser[];
  initialAnalytics: AnalyticsPayload;
}

export default function AdminClient({
  user,
  initialTab = "overview",
  initialBootstrap,
  initialUsers,
  initialAnalytics,
}: AdminClientProps) {
  const [tab, setTab] = useState<AdminTabId>(initialTab);
  const [bootstrap, setBootstrap] = useState(initialBootstrap);
  const [usersList, setUsersList] = useState<AppUser[]>(initialUsers);
  const [analytics, setAnalytics] = useState(initialAnalytics);
  const [settingsForm, setSettingsForm] = useState<CafeSettings>(
    initialBootstrap.settings
  );
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);

  // Product Modal & form (Tambah / Edit)
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [newProd, setNewProd] = useState({
    name: "",
    description: "",
    category_id: initialBootstrap.categories[0]?.id || "cat-coffee",
    price: "28000",
    station: "bar" as "bar" | "kitchen",
    is_combo: false,
    combo_items: "",
    modifiers: "Less Sugar, Extra Shot",
    image_emoji: "",
  });

  // New Table form
  const [newTable, setNewTable] = useState({
    floor_id: initialBootstrap.floors[0]?.id || "flr-1",
    name: "",
    seats: "4",
    shape: "square" as "square" | "round" | "rect",
    pos_x: "80",
    pos_y: "80",
  });

  // New Promo / Member / Gift Card forms
  const [newPromo, setNewPromo] = useState({
    code: "",
    name: "",
    discount_type: "percent" as "percent" | "fixed",
    discount_value: "15",
    min_order: "50000",
  });
  const [newMember, setNewMember] = useState({ name: "", phone: "", points: "10" });
  const [newGiftCard, setNewGiftCard] = useState({ code: "", balance: "100000" });

  // User Management Modal & Form
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [savingUser, setSavingUser] = useState(false);
  const [userError, setUserError] = useState("");
  const [userForm, setUserForm] = useState({
    username: "",
    password: "",
    name: "",
    role: "cashier" as UserRole,
    phone: "",
    address: "",
    avatar: "",
  });

  function notify(msg: string, type: "success" | "error" = "success") {
    setNotice({
      id: Date.now(),
      title: type === "error" ? "Gagal" : "Berhasil Disimpan!",
      message: msg,
      type,
    });
    setTimeout(() => setNotice(null), 3600);
  }

  async function reloadAll() {
    const [bRes, aRes, uRes] = await Promise.all([
      fetch("/api/bootstrap", { cache: "no-store" }),
      fetch("/api/admin/analytics", { cache: "no-store" }),
      fetch("/api/admin/users", { cache: "no-store" }),
    ]);
    if (bRes.ok) {
      const b = await bRes.json();
      setBootstrap(b);
      setSettingsForm(b.settings);
    }
    if (aRes.ok) {
      setAnalytics(await aRes.json());
    }
    if (uRes.ok) {
      const u = await uRes.json();
      setUsersList(u.users || []);
    }
  }

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const maxDim = 192;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL("image/png");
          setSettingsForm((prev) => ({ ...prev, cafe_logo: dataUrl }));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusyLabel("Menyimpan pengaturan...");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settingsForm),
      });
      if (res.ok) {
        const json = await res.json();
        window.dispatchEvent(
          new CustomEvent("cafe-branding-updated", { detail: json.settings })
        );
        notify("Pengaturan berhasil disimpan!");
        await reloadAll();
      } else {
        const err = await res.json().catch(() => ({}));
        notify(err.error || "Gagal menyimpan pengaturan", "error");
      }
    } finally {
      setBusyLabel(null);
    }
  }

  function handleProductImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const maxDim = 360;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
          setNewProd((prev) => ({ ...prev, image_emoji: dataUrl }));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function openCreateProductModal() {
    setEditingProductId(null);
    setNewProd({
      name: "",
      description: "",
      category_id: bootstrap.categories[0]?.id || "cat-coffee",
      price: "28000",
      station: "bar",
      is_combo: false,
      combo_items: "",
      modifiers: "Less Sugar, Extra Shot",
      image_emoji: "",
    });
    setProductModalOpen(true);
  }

  function openEditProductModal(prod: Product) {
    setEditingProductId(prod.id);
    setNewProd({
      name: prod.name,
      description: prod.description || "",
      category_id: prod.category_id,
      price: String(prod.price),
      station: prod.station,
      is_combo: prod.is_combo,
      combo_items: prod.combo_items || "",
      modifiers: (prod.modifiers || []).join(", "),
      image_emoji: prod.image_emoji || "",
    });
    setProductModalOpen(true);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSavingProduct(true);
    setBusyLabel(editingProductId ? "Memperbarui menu..." : "Menambahkan menu baru...");
    try {
      const payload = {
        ...(editingProductId ? { id: editingProductId } : {}),
        ...newProd,
        price: Number(newProd.price),
        modifiers: newProd.modifiers
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      };
      const res = await fetch("/api/admin/products", {
        method: editingProductId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setProductModalOpen(false);
        setEditingProductId(null);
        notify(
          editingProductId
            ? "Menu berhasil diperbarui!"
            : "Menu baru berhasil ditambahkan!"
        );
        await reloadAll();
      } else {
        const err = await res.json().catch(() => ({}));
        notify(err.error || "Gagal menyimpan menu", "error");
      }
    } finally {
      setSavingProduct(false);
      setBusyLabel(null);
    }
  }

  async function toggleProductAvailability(prod: Product) {
    setBusyLabel("Mengubah status menu...");
    try {
      await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: prod.id, available: !prod.available }),
      });
      notify(
        `${prod.name} ditandai ${!prod.available ? "Tersedia" : "Habis"}`
      );
      await reloadAll();
    } finally {
      setBusyLabel(null);
    }
  }

  async function deleteProduct(id: string) {
    setBusyLabel("Menghapus menu...");
    try {
      await fetch(`/api/admin/products?id=${id}`, { method: "DELETE" });
      notify("Menu berhasil dihapus");
      await reloadAll();
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleCreateTable(e: React.FormEvent) {
    e.preventDefault();
    setBusyLabel("Menambahkan meja...");
    try {
      const res = await fetch("/api/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newTable,
          seats: Number(newTable.seats),
          pos_x: Number(newTable.pos_x),
          pos_y: Number(newTable.pos_y),
        }),
      });
      if (res.ok) {
        setNewTable((t) => ({ ...t, name: "" }));
        notify("Meja baru berhasil ditambahkan ke denah lantai!");
        await reloadAll();
      }
    } finally {
      setBusyLabel(null);
    }
  }

  async function deleteTable(id: string) {
    setBusyLabel("Menghapus meja...");
    try {
      await fetch(`/api/tables?id=${id}`, { method: "DELETE" });
      notify("Meja berhasil dihapus");
      await reloadAll();
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleCreatePromo(e: React.FormEvent) {
    e.preventDefault();
    setBusyLabel("Menyimpan promo...");
    try {
      const res = await fetch("/api/admin/promos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "promo", ...newPromo }),
      });
      if (res.ok) {
        setNewPromo((p) => ({ ...p, code: "", name: "" }));
        notify("Promo baru berhasil ditambahkan!");
        await reloadAll();
      }
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleCreateMember(e: React.FormEvent) {
    e.preventDefault();
    setBusyLabel("Mendaftarkan member...");
    try {
      const res = await fetch("/api/admin/promos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "member", ...newMember }),
      });
      if (res.ok) {
        setNewMember({ name: "", phone: "", points: "10" });
        notify("Member loyalitas baru terdaftar!");
        await reloadAll();
      }
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleCreateGiftCard(e: React.FormEvent) {
    e.preventDefault();
    setBusyLabel("Menerbitkan Gift Card...");
    try {
      const res = await fetch("/api/admin/promos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "gift_card", ...newGiftCard }),
      });
      if (res.ok) {
        setNewGiftCard({ code: "", balance: "100000" });
        notify("Gift card baru diterbitkan!");
        await reloadAll();
      }
    } finally {
      setBusyLabel(null);
    }
  }

  function handleUserAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const maxDim = 192;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
          setUserForm((prev) => ({ ...prev, avatar: dataUrl }));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function openCreateUserModal() {
    setEditingUserId(null);
    setUserError("");
    setUserForm({
      username: "",
      password: "",
      name: "",
      role: "cashier",
      phone: "",
      address: "",
      avatar: "",
    });
    setUserModalOpen(true);
  }

  function openEditUserModal(u: AppUser) {
    setEditingUserId(u.id);
    setUserError("");
    setUserForm({
      username: u.username,
      password: "",
      name: u.name,
      role: u.role,
      phone: u.phone || "",
      address: u.address || "",
      avatar: u.avatar || "",
    });
    setUserModalOpen(true);
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    setUserError("");
    setSavingUser(true);
    setBusyLabel(editingUserId ? "Memperbarui profil user..." : "Menambahkan user baru...");
    try {
      const res = await fetch("/api/admin/users", {
        method: editingUserId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingUserId ? { id: editingUserId } : {}),
          ...userForm,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setUserError(json.error || "Gagal menyimpan user");
        return;
      }
      if (editingUserId === user.id) {
        window.dispatchEvent(
          new CustomEvent("user-profile-updated", {
            detail: { name: userForm.name, avatar: userForm.avatar },
          })
        );
      }
      setUserModalOpen(false);
      setEditingUserId(null);
      notify(editingUserId ? "Data user diperbarui!" : "User baru berhasil ditambahkan!");
      await reloadAll();
    } finally {
      setSavingUser(false);
      setBusyLabel(null);
    }
  }

  async function handleDeleteUser(u: AppUser) {
    setBusyLabel(`Menghapus user ${u.username}...`);
    try {
      const res = await fetch(`/api/admin/users?id=${u.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(json.error || "Gagal menghapus user", "error");
        return;
      }
      notify(`User "${u.username}" berhasil dihapus!`);
      await reloadAll();
    } finally {
      setBusyLabel(null);
    }
  }

  const tabTitles: Record<AdminTabId, string> = {
    overview: "Laporan & Transaksi",
    menu: "Manajemen Menu & Paket Kombo",
    tables: "Denah Meja & QR Self-Ordering",
    taxes: "Pajak, Layanan, Happy Hour & Profil Kafe",
    loyalty: "Promo, Member Loyalitas & Gift Card",
    users: "Manajemen User & Staf Kafe",
    settings: "Pengaturan Nama & Logo Kafe",
    receipt: "Pengaturan Struk, Ukuran Kertas & Template",
  };

  const sampleReceiptOrder: Order = {
    id: "preview-ord",
    order_number: "POS-0088",
    table_id: "tbl-2",
    table_name: "T02",
    order_type: "dine_in",
    source: "pos",
    status: "paid",
    member_id: "mem-1",
    member_name: "Budi Santoso",
    promo_code: null,
    happy_hour_applied: false,
    discount_amount: 0,
    points_redeemed: 0,
    subtotal: 82000,
    tax_rate: settingsForm.dine_in_tax_rate,
    tax_amount: Math.round((82000 * settingsForm.dine_in_tax_rate) / 100),
    service_rate: settingsForm.dine_in_service_rate,
    service_amount: Math.round((82000 * settingsForm.dine_in_service_rate) / 100),
    tip_amount: 5000,
    total:
      82000 +
      Math.round((82000 * settingsForm.dine_in_tax_rate) / 100) +
      Math.round((82000 * settingsForm.dine_in_service_rate) / 100),
    paid_amount:
      82000 +
      Math.round((82000 * settingsForm.dine_in_tax_rate) / 100) +
      Math.round((82000 * settingsForm.dine_in_service_rate) / 100),
    notes: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    items: [
      {
        id: "p1",
        order_id: "preview-ord",
        product_id: "prd-1",
        product_name: "Kopi Susu Gula Aren",
        station: "bar",
        qty: 2,
        paid_qty: 2,
        unit_price: 28000,
        notes: "Less Sugar",
        kds_status: "served",
        created_at: new Date().toISOString(),
      },
      {
        id: "p2",
        order_id: "preview-ord",
        product_id: "prd-8",
        product_name: "Butter Croissant",
        station: "kitchen",
        qty: 1,
        paid_qty: 1,
        unit_price: 26000,
        notes: "Hangatkan",
        kds_status: "served",
        created_at: new Date().toISOString(),
      },
    ],
    payments: [
      {
        id: "pay-1",
        order_id: "preview-ord",
        amount:
          82000 +
          Math.round((82000 * settingsForm.dine_in_tax_rate) / 100) +
          Math.round((82000 * settingsForm.dine_in_service_rate) / 100),
        tip_amount: 5000,
        method: "qris",
        split_label: "Full Payment",
        created_at: new Date().toISOString(),
      },
    ],
  };

  return (
    <div className="min-h-screen bg-[#F4F5F7] flex flex-col lg:flex-row">
      <SidebarNav
        user={user}
        branding={{
          title: bootstrap.settings.sidebar_title,
          subtitle: bootstrap.settings.sidebar_subtitle,
          logo: bootstrap.settings.cafe_logo,
        }}
        activeAdminTab={tab}
        onSelectAdminTab={setTab}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <SystemTopBar />

      <main className="flex-1 min-w-0 max-w-[1600px] w-full mx-auto p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-gray-900">
              {tabTitles[tab]}
            </h1>
            <p className="text-xs text-gray-500">
              Dashboard Admin • {bootstrap.settings.cafe_name}
            </p>
          </div>
        </div>

        {analytics.dbMode.isEphemeralVercel && (
          <div className="bg-amber-50 border border-amber-300 text-amber-950 p-4 rounded-2xl flex items-start gap-3 text-xs">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Mode Demo Vercel (Penyimpanan Sementara /tmp)</p>
              <p className="mt-0.5">
                Agar data transaksi & menu tersimpan permanen di Vercel, tambahkan{" "}
                <code className="bg-white px-1 py-0.5 rounded border">DATABASE_URL</code> &{" "}
                <code className="bg-white px-1 py-0.5 rounded border">DATABASE_AUTH_TOKEN</code>{" "}
                dari Turso (turso.tech) di Environment Variables proyek Vercel Anda.
              </p>
            </div>
          </div>
        )}

        <AnimatedToast notice={notice} onClose={() => setNotice(null)} />
        <LoadingOverlay show={Boolean(busyLabel)} label={busyLabel || ""} />

        {/* TAB 1: OVERVIEW & REPORTS */}
        {tab === "overview" && (
          <div className="space-y-5 animate-fade-in-up">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="menu-touch-card bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
                <p className="text-xs font-semibold text-gray-500">Total Omzet (Lunas)</p>
                <p className="text-2xl font-extrabold text-[#714B67] mt-1">
                  {formatIDR(analytics.kpis.totalRevenue)}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  {analytics.kpis.totalOrders} transaksi selesai •{" "}
                  {analytics.kpis.openOrdersCount} meja aktif
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
                <p className="text-xs font-semibold text-gray-500">Rata-Rata Struk</p>
                <p className="text-2xl font-extrabold text-[#017E84] mt-1">
                  {formatIDR(analytics.kpis.avgTicket)}
                </p>
                <p className="text-xs text-gray-500 mt-1">Per transaksi lunas</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
                <p className="text-xs font-semibold text-gray-500">Pajak & Biaya Layanan</p>
                <p className="text-2xl font-extrabold text-gray-900 mt-1">
                  {formatIDR(analytics.kpis.totalTax + analytics.kpis.totalService)}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Pajak {formatIDR(analytics.kpis.totalTax)} • Service{" "}
                  {formatIDR(analytics.kpis.totalService)}
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
                <p className="text-xs font-semibold text-gray-500">Total Uang Tip</p>
                <p className="text-2xl font-extrabold text-amber-600 mt-1">
                  {formatIDR(analytics.kpis.totalTips)}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Database:{" "}
                  {analytics.dbMode.isTurso
                    ? "Turso Cloud"
                    : analytics.dbMode.isEphemeralVercel
                    ? "Vercel Demo (/tmp)"
                    : "SQLite Lokal"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
                <h3 className="font-bold text-sm text-gray-900 mb-3">
                  Produk Terlaris
                </h3>
                <div className="space-y-2.5">
                  {analytics.topProducts.map((p) => (
                    <div
                      key={p.product_name}
                      className="flex items-center justify-between text-xs border-b border-gray-100 pb-2"
                    >
                      <div>
                        <span className="font-bold text-gray-800">{p.product_name}</span>
                        <span className="ml-2 text-[10px] uppercase px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                          {p.station}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-[#714B67]">
                          {p.total_qty} terjual
                        </span>
                        <p className="text-[11px] text-gray-500">
                          {formatIDR(p.total_rev)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
                <h3 className="font-bold text-sm text-gray-900 mb-3">
                  Rekap Metode Pembayaran
                </h3>
                <div className="space-y-2.5">
                  {analytics.paymentByMethod.map((m) => (
                    <div
                      key={m.method}
                      className="flex items-center justify-between text-xs border-b border-gray-100 pb-2"
                    >
                      <span className="font-bold uppercase text-gray-700">
                        {m.method} ({m.count}x)
                      </span>
                      <span className="font-extrabold text-[#017E84]">
                        {formatIDR(m.total)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm overflow-x-auto">
              <h3 className="font-bold text-sm text-gray-900 mb-3">
                Riwayat Transaksi Terbaru
              </h3>
              <table className="w-full min-w-[560px] text-xs text-left">
                <thead className="text-gray-500 border-b">
                  <tr>
                    <th className="py-2">No. Order</th>
                    <th className="py-2">Waktu</th>
                    <th className="py-2">Tipe / Meja</th>
                    <th className="py-2">Sumber</th>
                    <th className="py-2">Total (+Tip)</th>
                    <th className="py-2 text-right">Struk</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {analytics.recentOrders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-gray-50">
                      <td className="py-2.5 font-mono font-bold">{ord.order_number}</td>
                      <td className="py-2.5">{formatDateTime(ord.updated_at)}</td>
                      <td className="py-2.5">
                        {ord.order_type === "dine_in" ? "Dine-In" : "Takeaway"}
                        {ord.table_name ? ` (${ord.table_name})` : ""}
                      </td>
                      <td className="py-2.5 uppercase text-[10px] font-bold">
                        {ord.source}
                      </td>
                      <td className="py-2.5 font-bold text-[#714B67]">
                        {formatIDR(ord.total + ord.tip_amount)}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setReceiptOrder(ord)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border hover:bg-gray-100"
                        >
                          <Printer className="w-3.5 h-3.5" /> Struk
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: MENU & COMBO */}
        {tab === "menu" && (
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm overflow-x-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-base text-gray-900">
                  Daftar Produk & Kombo ({bootstrap.products.length})
                </h3>
                <p className="text-xs text-gray-500">
                  Kelola menu minuman (Bar), makanan (Dapur), dan paket kombo
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateProductModal}
                className="px-4 py-2.5 rounded-xl bg-[#714B67] hover:bg-[#5A3B52] text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm transition"
              >
                <Plus className="w-4 h-4" /> Tambah Menu
              </button>
            </div>

            <table className="w-full text-xs text-left">
              <thead className="border-b text-gray-500">
                <tr>
                  <th className="py-2.5">Menu</th>
                  <th className="py-2.5">Stasiun</th>
                  <th className="py-2.5">Harga</th>
                  <th className="py-2.5">Status</th>
                  <th className="py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {bootstrap.products.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50/70">
                    <td className="py-3">
                      <div className="flex items-center gap-3">
                        {isImageSrc(p.image_emoji) ? (
                          <img
                            src={p.image_emoji}
                            alt={p.name}
                            className="w-10 h-10 rounded-xl object-cover border border-gray-200 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-lg shrink-0">
                            {p.image_emoji || "☕"}
                          </div>
                        )}
                        <div>
                          <span className="font-bold text-gray-900">{p.name}</span>
                          {p.is_combo && (
                            <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-bold">
                              Kombo
                            </span>
                          )}
                          {p.combo_items && (
                            <p className="text-[11px] text-gray-500 mt-0.5">
                              {p.combo_items}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 uppercase text-[10px] font-bold">
                      <span
                        className={`px-2 py-0.5 rounded-full ${
                          p.station === "bar"
                            ? "bg-purple-100 text-purple-800"
                            : "bg-orange-100 text-orange-800"
                        }`}
                      >
                        {p.station === "bar" ? "Bar" : "Dapur"}
                      </span>
                    </td>
                    <td className="py-3 font-bold text-gray-800">{formatIDR(p.price)}</td>
                    <td className="py-3">
                      <button
                        type="button"
                        onClick={() => toggleProductAvailability(p)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          p.available
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {p.available ? "Tersedia" : "Habis"}
                      </button>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditProductModal(p)}
                          title="Edit Menu"
                          className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteProduct(p.id)}
                          title="Hapus Menu"
                          className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 3: TABLES & QR */}
        {tab === "tables" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <form
              onSubmit={handleCreateTable}
              className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-3 h-fit"
            >
              <h3 className="font-bold text-sm text-gray-900">Tambah Meja ke Denah</h3>
              <select
                value={newTable.floor_id}
                onChange={(e) => setNewTable({ ...newTable, floor_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border text-xs"
              >
                {bootstrap.floors.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Nama Meja (cth: T07 / VIP-2)"
                value={newTable.name}
                onChange={(e) => setNewTable({ ...newTable, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  placeholder="Jumlah Kursi"
                  value={newTable.seats}
                  onChange={(e) => setNewTable({ ...newTable, seats: e.target.value })}
                  className="px-3 py-2 rounded-xl border text-xs"
                />
                <select
                  value={newTable.shape}
                  onChange={(e) =>
                    setNewTable({
                      ...newTable,
                      shape: e.target.value as "square" | "round" | "rect",
                    })
                  }
                  className="px-3 py-2 rounded-xl border text-xs"
                >
                  <option value="square">Kotak</option>
                  <option value="round">Bulat</option>
                  <option value="rect">Persegi Panjang</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  placeholder="Posisi X (px)"
                  value={newTable.pos_x}
                  onChange={(e) => setNewTable({ ...newTable, pos_x: e.target.value })}
                  className="px-3 py-2 rounded-xl border text-xs"
                />
                <input
                  type="number"
                  placeholder="Posisi Y (px)"
                  value={newTable.pos_y}
                  onChange={(e) => setNewTable({ ...newTable, pos_y: e.target.value })}
                  className="px-3 py-2 rounded-xl border text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#017E84] text-white text-xs font-bold"
              >
                + Tambah Meja & Generate QR
              </button>
            </form>

            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {bootstrap.tables.map((t) => (
                <div
                  key={t.id}
                  className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm flex flex-col items-center text-center gap-2"
                >
                  <div className="w-full flex items-center justify-between text-xs">
                    <span className="font-extrabold text-sm text-[#714B67]">
                      Meja {t.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteTable(t.id)}
                      className="text-red-500 hover:bg-red-50 p-1 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <img
                    src={`/api/qr?url=${encodeURIComponent(
                      typeof window !== "undefined"
                        ? `${window.location.origin}/order/${t.id}`
                        : `/order/${t.id}`
                    )}`}
                    alt={`QR ${t.name}`}
                    className="w-28 h-28 border rounded-xl p-1"
                  />
                  <p className="text-[11px] text-gray-500">
                    {t.seats} Kursi • Posisi ({t.pos_x}, {t.pos_y})
                  </p>
                  <a
                    href={`/order/${t.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-1.5 rounded-lg bg-purple-50 text-[#714B67] text-xs font-bold flex items-center justify-center gap-1 hover:bg-purple-100"
                  >
                    <QrCode className="w-3.5 h-3.5" /> Buka Link Self-Order
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: TAXES, SERVICE, HAPPY HOUR & LOYALTY CONFIG */}
        {tab === "taxes" && (
          <form
            onSubmit={handleSaveSettings}
            className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm max-w-3xl space-y-6"
          >
            <h3 className="font-bold text-base text-gray-900">
              Konfigurasi Pajak Dine-In vs Takeaway, Happy Hour & Poin Loyalitas
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Nama Kafe
                </label>
                <input
                  type="text"
                  value={settingsForm.cafe_name}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, cafe_name: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Alamat Struk
                </label>
                <input
                  type="text"
                  value={settingsForm.cafe_address}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, cafe_address: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Telepon
                </label>
                <input
                  type="text"
                  value={settingsForm.cafe_phone}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, cafe_phone: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-purple-50/50 p-4 rounded-xl border border-purple-100">
              <div>
                <label className="block text-xs font-bold text-[#714B67] mb-1">
                  Pajak Dine-In (%)
                </label>
                <input
                  type="number"
                  value={settingsForm.dine_in_tax_rate}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      dine_in_tax_rate: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#714B67] mb-1">
                  Biaya Layanan Dine-In (%)
                </label>
                <input
                  type="number"
                  value={settingsForm.dine_in_service_rate}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      dine_in_service_rate: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#017E84] mb-1">
                  Pajak Takeaway (%)
                </label>
                <input
                  type="number"
                  value={settingsForm.takeaway_tax_rate}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      takeaway_tax_rate: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#017E84] mb-1">
                  Biaya Layanan Takeaway (%)
                </label>
                <input
                  type="number"
                  value={settingsForm.takeaway_service_rate}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      takeaway_service_rate: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border bg-white text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-pink-50/50 p-4 rounded-xl border border-pink-100">
              <div className="sm:col-span-3 flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={settingsForm.happy_hour_enabled}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      happy_hour_enabled: e.target.checked,
                    })
                  }
                />
                <span className="text-xs font-bold text-pink-900">
                  Aktifkan Happy Hour Otomatis
                </span>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Diskon (%)</label>
                <input
                  type="number"
                  value={settingsForm.happy_hour_discount}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      happy_hour_discount: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Jam Mulai</label>
                <input
                  type="time"
                  value={settingsForm.happy_hour_start}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      happy_hour_start: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Jam Selesai</label>
                <input
                  type="time"
                  value={settingsForm.happy_hour_end}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      happy_hour_end: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border bg-white text-xs"
                />
              </div>
            </div>

            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-[#714B67] hover:bg-[#5A3B52] text-white text-sm font-bold"
            >
              Simpan Pengaturan
            </button>
          </form>
        )}

        {/* TAB 5: PROMOS, LOYALTY MEMBERS & GIFT CARDS */}
        {tab === "loyalty" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Promos */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-4">
              <h3 className="font-bold text-sm flex items-center gap-2 text-[#714B67]">
                <Tag className="w-4 h-4" /> Kode Promo
              </h3>
              <form onSubmit={handleCreatePromo} className="space-y-2">
                <input
                  type="text"
                  required
                  placeholder="Kode (cth: PAGI20)"
                  value={newPromo.code}
                  onChange={(e) => setNewPromo({ ...newPromo, code: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border text-xs uppercase"
                />
                <input
                  type="text"
                  required
                  placeholder="Nama Promo"
                  value={newPromo.name}
                  onChange={(e) => setNewPromo({ ...newPromo, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newPromo.discount_type}
                    onChange={(e) =>
                      setNewPromo({
                        ...newPromo,
                        discount_type: e.target.value as "percent" | "fixed",
                      })
                    }
                    className="px-3 py-2 rounded-xl border text-xs"
                  >
                    <option value="percent">Persen (%)</option>
                    <option value="fixed">Nominal (Rp)</option>
                  </select>
                  <input
                    type="number"
                    value={newPromo.discount_value}
                    onChange={(e) =>
                      setNewPromo({ ...newPromo, discount_value: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-[#714B67] text-white text-xs font-bold"
                >
                  + Buat Promo
                </button>
              </form>
              <div className="space-y-2 pt-2 border-t text-xs">
                {bootstrap.promos.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50"
                  >
                    <div>
                      <span className="font-mono font-bold text-[#714B67]">{p.code}</span>
                      <p className="text-[11px] text-gray-500">{p.name}</p>
                    </div>
                    <span className="font-bold">
                      {p.discount_type === "percent"
                        ? `${p.discount_value}%`
                        : formatIDR(p.discount_value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Members */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-4">
              <h3 className="font-bold text-sm flex items-center gap-2 text-[#017E84]">
                <Users className="w-4 h-4" /> Member Loyalitas
              </h3>
              <form onSubmit={handleCreateMember} className="space-y-2">
                <input
                  type="text"
                  required
                  placeholder="Nama Member"
                  value={newMember.name}
                  onChange={(e) => setNewMember({ ...newMember, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="No. HP"
                    value={newMember.phone}
                    onChange={(e) => setNewMember({ ...newMember, phone: e.target.value })}
                    className="px-3 py-2 rounded-xl border text-xs"
                  />
                  <input
                    type="number"
                    placeholder="Poin Awal"
                    value={newMember.points}
                    onChange={(e) => setNewMember({ ...newMember, points: e.target.value })}
                    className="px-3 py-2 rounded-xl border text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-[#017E84] text-white text-xs font-bold"
                >
                  + Daftar Member
                </button>
              </form>
              <div className="space-y-2 pt-2 border-t text-xs">
                {bootstrap.members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50"
                  >
                    <div>
                      <span className="font-bold">{m.name}</span>
                      <p className="text-[11px] text-gray-500">
                        {m.phone} • {m.tier}
                      </p>
                    </div>
                    <span className="font-extrabold text-[#017E84]">{m.points} pts</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Gift Cards */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-4">
              <h3 className="font-bold text-sm flex items-center gap-2 text-amber-700">
                <Gift className="w-4 h-4" /> Kartu Hadiah (Gift Card)
              </h3>
              <form onSubmit={handleCreateGiftCard} className="space-y-2">
                <input
                  type="text"
                  required
                  placeholder="Kode (cth: GC-LEBARAN-200K)"
                  value={newGiftCard.code}
                  onChange={(e) => setNewGiftCard({ ...newGiftCard, code: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border text-xs uppercase font-mono"
                />
                <input
                  type="number"
                  required
                  placeholder="Saldo Awal (Rp)"
                  value={newGiftCard.balance}
                  onChange={(e) => setNewGiftCard({ ...newGiftCard, balance: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-amber-600 text-white text-xs font-bold"
                >
                  + Terbitkan Gift Card
                </button>
              </form>
              <div className="space-y-2 pt-2 border-t text-xs">
                {bootstrap.giftCards.map((g) => (
                  <div
                    key={g.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/70 border border-amber-100"
                  >
                    <div>
                      <span className="font-mono font-bold text-amber-900">{g.code}</span>
                      <p className="text-[11px] text-amber-700">
                        Awal: {formatIDR(g.initial_balance)}
                      </p>
                    </div>
                    <span className="font-extrabold text-amber-900">
                      {formatIDR(g.balance)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: USER MANAGEMENT */}
        {tab === "users" && (
          <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm overflow-x-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-base text-gray-900">
                  Daftar User &amp; Staf Kafe ({usersList.length})
                </h3>
                <p className="text-xs text-gray-500">
                  Kelola akun login kasir, barista, dapur, dan administrator lengkap dengan nomor telepon &amp; alamat.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateUserModal}
                className="px-4 py-2.5 rounded-xl bg-[#714B67] hover:bg-[#5A3B52] text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm transition"
              >
                <UserPlus className="w-4 h-4" /> Tambah User
              </button>
            </div>

            <table className="w-full text-xs text-left">
              <thead className="border-b text-gray-500">
                <tr>
                  <th className="py-2.5">Nama Lengkap &amp; Username</th>
                  <th className="py-2.5">Jabatan (Role)</th>
                  <th className="py-2.5">No. Telepon Aktif</th>
                  <th className="py-2.5">Alamat</th>
                  <th className="py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {usersList.map((u) => {
                  const isSelf = u.id === user.id;
                  return (
                    <tr key={u.id} className="hover:bg-gray-50/70">
                      <td className="py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#714B67] to-[#017E84] text-white font-extrabold text-xs flex items-center justify-center shrink-0 overflow-hidden border border-gray-200 shadow-sm">
                            {u.avatar ? (
                              <img
                                src={u.avatar}
                                alt={u.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              (u.name || u.username).charAt(0).toUpperCase()
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-gray-900">
                              {u.name}
                              {isSelf && (
                                <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                                  Sedang Login
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] font-mono text-gray-500">
                              @{u.username}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3">
                        <span
                          className={`uppercase text-[10px] px-2 py-0.5 rounded-full font-bold ${
                            u.role === "admin"
                              ? "bg-purple-100 text-purple-800"
                              : u.role === "cashier"
                              ? "bg-teal-100 text-teal-800"
                              : u.role === "barista"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-orange-100 text-orange-800"
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="py-3 text-gray-700">
                        {u.phone ? (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3 text-gray-400" />
                            {u.phone}
                          </span>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="py-3 text-gray-700 max-w-xs">
                        {u.address ? (
                          <span className="inline-flex items-start gap-1">
                            <MapPin className="w-3 h-3 text-gray-400 shrink-0 mt-0.5" />
                            <span>{u.address}</span>
                          </span>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditUserModal(u)}
                            title="Edit User"
                            className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-lg"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => handleDeleteUser(u)}
                            title={
                              isSelf
                                ? "Akun aktif tidak dapat dihapus"
                                : "Hapus User"
                            }
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 7: SETTINGS / BRANDING */}
        {tab === "settings" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <form
              onSubmit={handleSaveSettings}
              className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 p-6 shadow-sm space-y-5"
            >
              <div>
                <h3 className="font-bold text-base text-gray-900">
                  Identitas Aplikasi, Sidebar & Logo Kafe
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Ubah nama aplikasi di sidebar (menggantikan &quot;Kopi Nusantara&quot; &amp; &quot;Odoo Cafe POS&quot;) serta upload logo kafe Anda.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Nama Utama di Sidebar
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="cth: Kopi Nusantara"
                    value={settingsForm.sidebar_title}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        sidebar_title: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Subjudul di Sidebar
                  </label>
                  <input
                    type="text"
                    placeholder="cth: Odoo Cafe POS"
                    value={settingsForm.sidebar_subtitle}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        sidebar_subtitle: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-gray-100">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Nama Kafe (Struk &amp; Self-Order)
                  </label>
                  <input
                    type="text"
                    value={settingsForm.cafe_name}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, cafe_name: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Alamat Kafe
                  </label>
                  <input
                    type="text"
                    value={settingsForm.cafe_address}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, cafe_address: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Nomor Telepon
                  </label>
                  <input
                    type="text"
                    value={settingsForm.cafe_phone}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, cafe_phone: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs"
                  />
                </div>
              </div>

              {/* Upload Logo */}
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-3">
                <label className="block text-xs font-bold text-gray-800">
                  Upload Gambar Ikon / Logo Kafe
                </label>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-[#5B3952] flex items-center justify-center overflow-hidden border border-purple-300 shadow-sm shrink-0">
                    {settingsForm.cafe_logo ? (
                      <img
                        src={settingsForm.cafe_logo}
                        alt="Logo Kafe"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Coffee className="w-8 h-8 text-amber-300" />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer px-4 py-2 rounded-xl bg-white border border-gray-300 hover:bg-gray-100 text-xs font-bold text-gray-800 inline-flex items-center gap-2 shadow-sm">
                      <Upload className="w-4 h-4 text-[#714B67]" />
                      Pilih Gambar (PNG / JPG / WebP)
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                    </label>

                    {settingsForm.cafe_logo && (
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsForm({ ...settingsForm, cafe_logo: "" })
                        }
                        className="px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100"
                      >
                        Reset Ikon Default
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-gray-500">
                  Gambar otomatis disesuaikan ukurannya dan disimpan ke database agar langsung tampil di semua perangkat.
                </p>
              </div>

              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-[#714B67] hover:bg-[#5A3B52] text-white text-sm font-bold shadow-sm"
              >
                Simpan Pengaturan Tampilan
              </button>
            </form>

            {/* Live Preview Card */}
            <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-3 h-fit">
              <div className="flex items-center gap-2 text-xs font-bold text-gray-700">
                <ImageIcon className="w-4 h-4 text-[#714B67]" />
                Pratinjau Header Sidebar
              </div>
              <div className="rounded-xl bg-[#5B3952] text-white p-4 flex items-center gap-3 shadow-inner">
                <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0 overflow-hidden">
                  {settingsForm.cafe_logo ? (
                    <img
                      src={settingsForm.cafe_logo}
                      alt="Preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Coffee className="w-6 h-6 text-amber-300" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-sm leading-tight truncate">
                    {settingsForm.sidebar_title || "Kopi Nusantara"}
                  </p>
                  <p className="text-[11px] text-purple-200/80 truncate">
                    {settingsForm.sidebar_subtitle || "Odoo Cafe POS"}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-gray-500">
                Klik <strong>Simpan Pengaturan Tampilan</strong> untuk menerapkan perubahan ke sidebar secara langsung.
              </p>
            </div>
          </div>
        )}

        {/* TAB 8: RECEIPT SETTINGS */}
        {tab === "receipt" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={handleSaveSettings}
              className="lg:col-span-7 bg-white rounded-2xl border border-gray-200 p-6 shadow-sm space-y-5 h-fit"
            >
              <div>
                <h3 className="font-bold text-base text-gray-900">
                  Pengaturan Kertas &amp; Template Struk Pembayaran
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Pilih ukuran kertas printer kasir, gaya tampilan struk, dan catatan khusus di struk.
                </p>
              </div>

              {/* Paper Size */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-2">
                  Ukuran Kertas Struk
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    {
                      id: "58mm",
                      title: "58 mm",
                      desc: "Thermal Mini / Bluetooth",
                    },
                    {
                      id: "80mm",
                      title: "80 mm",
                      desc: "Thermal Standar Kasir",
                    },
                    {
                      id: "a4",
                      title: "A4 / Lebar",
                      desc: "Printer Inkjet / Laser",
                    },
                  ].map((ps) => {
                    const active = settingsForm.receipt_paper_size === ps.id;
                    return (
                      <button
                        key={ps.id}
                        type="button"
                        onClick={() =>
                          setSettingsForm({
                            ...settingsForm,
                            receipt_paper_size: ps.id as CafeSettings["receipt_paper_size"],
                          })
                        }
                        className={`p-3 rounded-xl border text-left transition ${
                          active
                            ? "border-[#714B67] bg-purple-50 ring-2 ring-[#714B67]/30"
                            : "border-gray-200 hover:bg-gray-50"
                        }`}
                      >
                        <p className="font-extrabold text-sm text-gray-900">
                          {ps.title}
                        </p>
                        <p className="text-[11px] text-gray-500 mt-0.5">{ps.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Receipt Display Template */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-2">
                  Template Mode Tampilan Struk
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      id: "classic",
                      title: "Klasik Thermal",
                      desc: "Font mesin kasir monospace & garis putus-putus",
                    },
                    {
                      id: "modern",
                      title: "Modern Minimalist",
                      desc: "Header blok warna kafe & tipografi rapi",
                    },
                    {
                      id: "elegant",
                      title: "Cafe Elegant",
                      desc: "Bingkai elegan dengan kotak ringkasan total",
                    },
                  ].map((tpl) => {
                    const active = settingsForm.receipt_template === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() =>
                          setSettingsForm({
                            ...settingsForm,
                            receipt_template: tpl.id as CafeSettings["receipt_template"],
                          })
                        }
                        className={`p-3 rounded-xl border text-left transition ${
                          active
                            ? "border-[#017E84] bg-teal-50 ring-2 ring-[#017E84]/30"
                            : "border-gray-200 hover:bg-gray-50"
                        }`}
                      >
                        <p className="font-extrabold text-xs text-gray-900">
                          {tpl.title}
                        </p>
                        <p className="text-[11px] text-gray-500 mt-1">{tpl.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Header / Footer & Logo Toggle */}
              <div className="space-y-3 pt-2 border-t border-gray-100">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Catatan Atas Struk (Opsional — mis. Info WiFi / IG)
                  </label>
                  <input
                    type="text"
                    placeholder="cth: Free WiFi: KopiNusantara • IG: @kopinusantara"
                    value={settingsForm.receipt_header}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        receipt_header: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Ucapan Bawah Struk (Footer)
                  </label>
                  <input
                    type="text"
                    placeholder="cth: Terima kasih telah berkunjung!"
                    value={settingsForm.receipt_footer}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        receipt_footer: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-xs"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-gray-800 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={settingsForm.receipt_show_logo}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        receipt_show_logo: e.target.checked,
                      })
                    }
                  />
                  Tampilkan Logo Kafe di Bagian Atas Struk
                </label>
              </div>

              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-[#714B67] hover:bg-[#5A3B52] text-white text-sm font-bold shadow-sm"
              >
                Simpan Pengaturan Struk
              </button>
            </form>

            {/* Live Receipt Preview */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-3 h-fit">
              <div className="flex items-center justify-between text-xs font-bold text-gray-700">
                <span className="flex items-center gap-1.5">
                  <Printer className="w-4 h-4 text-[#714B67]" />
                  Pratinjau Struk ({settingsForm.receipt_paper_size.toUpperCase()})
                </span>
                <span className="text-[11px] text-gray-500 font-normal">
                  Live Preview
                </span>
              </div>

              <div className="bg-gray-100 rounded-xl p-4 overflow-x-auto border border-gray-200">
                <ReceiptPreview order={sampleReceiptOrder} settings={settingsForm} />
              </div>
            </div>
          </div>
        )}
      </main>
        <AppFooter />
      </div>

      <ReceiptModal
        order={receiptOrder}
        settings={bootstrap.settings}
        onClose={() => setReceiptOrder(null)}
      />

      {/* Pop-up Modal Tambah / Edit Menu */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-pop-in">
            <div className="bg-[#714B67] text-white px-6 py-4 flex items-center justify-between">
              <h3 className="font-bold text-base">
                {editingProductId ? "Edit Menu / Paket Kombo" : "Tambah Menu / Paket Kombo"}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Nama Menu
                </label>
                <input
                  type="text"
                  required
                  placeholder="cth: Hazelnut Latte"
                  value={newProd.name}
                  onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#714B67]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Kategori
                  </label>
                  <select
                    value={newProd.category_id}
                    onChange={(e) =>
                      setNewProd({ ...newProd, category_id: e.target.value })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm bg-white"
                  >
                    {bootstrap.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Harga (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    placeholder="28000"
                    value={newProd.price}
                    onChange={(e) => setNewProd({ ...newProd, price: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Stasiun Pembuatan
                </label>
                <select
                  value={newProd.station}
                  onChange={(e) =>
                    setNewProd({
                      ...newProd,
                      station: e.target.value as "bar" | "kitchen",
                    })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm bg-white"
                >
                  <option value="bar">Stasiun Bar (Barista)</option>
                  <option value="kitchen">Stasiun Dapur (Kitchen)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Deskripsi Singkat Menu (Opsional — tampil di QR Menu Meja)
                </label>
                <input
                  type="text"
                  placeholder="cth: Espresso double shot dengan susu segar & gula aren"
                  value={newProd.description}
                  onChange={(e) =>
                    setNewProd({ ...newProd, description: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm"
                />
              </div>

              {/* Upload Gambar Menu */}
              <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-200 space-y-2.5">
                <label className="block text-xs font-bold text-gray-800">
                  Foto / Gambar Menu (Tampil di Kasir &amp; QR Menu Meja)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="w-16 h-16 rounded-2xl border border-gray-300 bg-white flex items-center justify-center overflow-hidden shrink-0">
                    {isImageSrc(newProd.image_emoji) ? (
                      <img
                        src={newProd.image_emoji}
                        alt="Preview Menu"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-7 h-7 text-gray-300" />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer px-4 py-2 rounded-xl bg-white border border-gray-300 hover:bg-gray-100 text-xs font-bold text-gray-800 inline-flex items-center gap-2 shadow-sm">
                      <Upload className="w-4 h-4 text-[#714B67]" />
                      Upload Gambar Menu
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleProductImageUpload}
                        className="hidden"
                      />
                    </label>

                    {isImageSrc(newProd.image_emoji) && (
                      <button
                        type="button"
                        onClick={() =>
                          setNewProd({ ...newProd, image_emoji: "" })
                        }
                        className="px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100"
                      >
                        Hapus Gambar
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-gray-500">
                  Format JPG / PNG / WebP otomatis dikompres agar ringan &amp; tampil tajam di menu QR pelanggan.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Pilihan Catatan Cepat (pisahkan dengan koma)
                </label>
                <input
                  type="text"
                  placeholder="Less Sugar, Extra Shot, No Ice"
                  value={newProd.modifiers}
                  onChange={(e) =>
                    setNewProd({ ...newProd, modifiers: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm"
                />
              </div>

              <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-200 space-y-2.5">
                <label className="flex items-center gap-2 text-xs font-bold text-gray-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newProd.is_combo}
                    onChange={(e) =>
                      setNewProd({ ...newProd, is_combo: e.target.checked })
                    }
                  />
                  Tandai sebagai Paket Kombo
                </label>

                {newProd.is_combo && (
                  <input
                    type="text"
                    placeholder="Isi kombo (cth: 1x Latte + 1x Croissant)"
                    value={newProd.combo_items}
                    onChange={(e) =>
                      setNewProd({ ...newProd, combo_items: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-300 bg-white text-xs"
                  />
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-5 py-2.5 rounded-xl bg-[#714B67] hover:bg-[#5A3B52] disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  {savingProduct
                    ? "Menyimpan..."
                    : editingProductId
                    ? "Simpan Perubahan"
                    : "Simpan Menu"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Pop-up Modal Tambah / Edit User */}
      {userModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-pop-in">
            <div className="bg-[#714B67] text-white px-6 py-4 flex items-center justify-between">
              <h3 className="font-bold text-base">
                {editingUserId ? "Edit Data User" : "Tambah User Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveUser}
              className="p-6 space-y-4 max-h-[80vh] overflow-y-auto"
            >
              {/* Upload Foto Profil */}
              <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-200 flex flex-wrap items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#714B67] to-[#017E84] text-white font-extrabold text-xl flex items-center justify-center overflow-hidden border-2 border-white shadow-md shrink-0">
                  {userForm.avatar ? (
                    <img
                      src={userForm.avatar}
                      alt="Foto Profil"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    (userForm.name || userForm.username || "U").charAt(0).toUpperCase()
                  )}
                </div>
                <div className="space-y-1.5 flex-1 min-w-[180px]">
                  <p className="text-xs font-bold text-gray-800">
                    Foto Profil User (Tampil di Sidebar &amp; Daftar Staf)
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="btn-touch cursor-pointer px-3.5 py-1.5 rounded-xl bg-white border border-gray-300 hover:bg-gray-100 text-xs font-bold text-gray-800 inline-flex items-center gap-1.5 shadow-sm">
                      <Upload className="w-3.5 h-3.5 text-[#714B67]" />
                      Upload Foto
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUserAvatarUpload}
                        className="hidden"
                      />
                    </label>
                    {userForm.avatar && (
                      <button
                        type="button"
                        onClick={() => setUserForm({ ...userForm, avatar: "" })}
                        className="px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  placeholder="cth: Ahmad Pratama"
                  value={userForm.name}
                  onChange={(e) =>
                    setUserForm({ ...userForm, name: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#714B67]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Username (untuk Login)
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingUserId)}
                    placeholder="cth: kasir2"
                    value={userForm.username}
                    onChange={(e) =>
                      setUserForm({ ...userForm, username: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm disabled:bg-gray-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    {editingUserId
                      ? "Password Baru (Opsional)"
                      : "Password"}
                  </label>
                  <input
                    type="password"
                    required={!editingUserId}
                    placeholder={
                      editingUserId
                        ? "Kosongkan jika tidak diubah"
                        : "Minimal 4 karakter"
                    }
                    value={userForm.password}
                    onChange={(e) =>
                      setUserForm({ ...userForm, password: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Jabatan / Role
                  </label>
                  <select
                    value={userForm.role}
                    onChange={(e) =>
                      setUserForm({
                        ...userForm,
                        role: e.target.value as UserRole,
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-300 text-sm bg-white"
                  >
                    <option value="cashier">Kasir</option>
                    <option value="barista">Barista</option>
                    <option value="kitchen">Dapur (Kitchen)</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Nomor Telepon Aktif
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="cth: 081234567890"
                    value={userForm.phone}
                    onChange={(e) =>
                      setUserForm({ ...userForm, phone: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Alamat Lengkap
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="cth: Jl. Melati No. 12, Jakarta Selatan"
                  value={userForm.address}
                  onChange={(e) =>
                    setUserForm({ ...userForm, address: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm"
                />
              </div>

              {userError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-xl text-xs font-medium">
                  {userError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="px-5 py-2.5 rounded-xl bg-[#714B67] hover:bg-[#5A3B52] disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <UserPlus className="w-4 h-4" />
                  {savingUser
                    ? "Menyimpan..."
                    : editingUserId
                    ? "Simpan Perubahan"
                    : "Simpan User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
