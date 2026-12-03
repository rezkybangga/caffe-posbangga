"use client";

import { useEffect, useRef, useState } from "react";
import {
  Armchair,
  ArrowRightLeft,
  BellRing,
  Coffee,
  DoorOpen,
  Minus,
  Move,
  Plus,
  QrCode,
  RotateCcw,
  Save,
  SlidersHorizontal,
} from "lucide-react";
import type { CafeTable, TableStatus } from "@/lib/types";
import { formatIDR } from "@/lib/format";

interface FloorPlanSimulatorProps {
  tables: CafeTable[];
  floorName: string;
  isAdmin: boolean;
  isOffline: boolean;
  transferSourceTable: CafeTable | null;
  onSelectTable: (tbl: CafeTable) => void;
  onSetTransferSource: (tbl: CafeTable | null) => void;
  onOpenQr: (tbl: CafeTable) => void;
  onClearServiceCall: (e: React.MouseEvent, tableId: string) => void;
  onSaveLayout: (
    updated: Array<{
      id: string;
      pos_x: number;
      pos_y: number;
      seats: number;
      shape: CafeTable["shape"];
    }>
  ) => Promise<void>;
  onSimulateStatus: (tableId: string, status: TableStatus) => Promise<void>;
}

interface ChairCoord {
  left: number;
  top: number;
  rotateDeg: number;
}

function getTableDimensions(shape: CafeTable["shape"]) {
  if (shape === "round") return { w: 116, h: 116 };
  if (shape === "rect") return { w: 168, h: 112 };
  return { w: 124, h: 112 };
}

function computeChairCoords(
  seats: number,
  shape: CafeTable["shape"]
): ChairCoord[] {
  const count = Math.max(1, Math.min(12, seats));
  const { w, h } = getTableDimensions(shape);
  const pad = 26;
  const cx = pad + w / 2;
  const cy = pad + h / 2;

  if (shape === "round") {
    const r = w / 2 + 13;
    return Array.from({ length: count }, (_, i) => {
      const angle = (i * 2 * Math.PI) / count - Math.PI / 2;
      return {
        left: cx + r * Math.cos(angle),
        top: cy + r * Math.sin(angle),
        rotateDeg: (angle * 180) / Math.PI + 90,
      };
    });
  }

  // Distribute chairs neatly on Top, Bottom, Left, Right sides for square / rect
  let topCnt = 0;
  let bottomCnt = 0;
  let leftCnt = 0;
  let rightCnt = 0;

  if (shape === "square" && count <= 4) {
    if (count >= 1) topCnt = 1;
    if (count >= 2) bottomCnt = 1;
    if (count >= 3) leftCnt = 1;
    if (count >= 4) rightCnt = 1;
  } else {
    const hasSideSeats = count >= 5 || (shape === "square" && count >= 3);
    if (hasSideSeats && count >= 4) {
      leftCnt = 1;
      rightCnt = 1;
      const rem = count - 2;
      topCnt = Math.ceil(rem / 2);
      bottomCnt = Math.floor(rem / 2);
    } else {
      topCnt = Math.ceil(count / 2);
      bottomCnt = Math.floor(count / 2);
    }
  }

  const coords: ChairCoord[] = [];
  const offset = 13;

  for (let i = 0; i < topCnt; i++) {
    const x = pad + ((i + 1) * w) / (topCnt + 1);
    coords.push({ left: x, top: pad - offset, rotateDeg: 0 });
  }
  for (let i = 0; i < bottomCnt; i++) {
    const x = pad + ((i + 1) * w) / (bottomCnt + 1);
    coords.push({ left: x, top: pad + h + offset, rotateDeg: 180 });
  }
  for (let i = 0; i < leftCnt; i++) {
    const y = pad + ((i + 1) * h) / (leftCnt + 1);
    coords.push({ left: pad - offset, top: y, rotateDeg: -90 });
  }
  for (let i = 0; i < rightCnt; i++) {
    const y = pad + ((i + 1) * h) / (rightCnt + 1);
    coords.push({ left: pad + w + offset, top: y, rotateDeg: 90 });
  }

  return coords;
}

function ChairVisual({
  coord,
  status,
}: {
  coord: ChairCoord;
  status: "available" | "occupied" | "needs_service";
}) {
  const seatCls =
    status === "needs_service"
      ? "bg-amber-300 border-amber-600"
      : status === "occupied"
      ? "bg-[#017E84] border-[#014d50]"
      : "bg-emerald-50 border-emerald-500";

  const backCls =
    status === "needs_service"
      ? "bg-amber-600"
      : status === "occupied"
      ? "bg-[#014d50]"
      : "bg-emerald-600";

  return (
    <div
      style={{
        left: `${coord.left}px`,
        top: `${coord.top}px`,
        transform: `translate(-50%, -50%) rotate(${coord.rotateDeg}deg)`,
      }}
      className="absolute pointer-events-none transition-all duration-200"
    >
      <div className="flex flex-col items-center">
        {/* Backrest */}
        <div className={`w-6 h-1.5 rounded-t-full ${backCls}`} />
        {/* Seat Cushion */}
        <div
          className={`w-6 h-3 rounded-b-md border shadow-sm transition-colors ${seatCls}`}
        />
      </div>
    </div>
  );
}

export default function FloorPlanSimulator({
  tables,
  floorName,
  isAdmin,
  isOffline,
  transferSourceTable,
  onSelectTable,
  onSetTransferSource,
  onOpenQr,
  onClearServiceCall,
  onSaveLayout,
  onSimulateStatus,
}: FloorPlanSimulatorProps) {
  const [simulatorMode, setSimulatorMode] = useState(false);
  const [draftTables, setDraftTables] = useState<CafeTable[]>(tables);
  const [selectedSimId, setSelectedSimId] = useState<string | null>(
    tables[0]?.id || null
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    tableId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (!dirty) {
      setDraftTables(tables);
      if (tables.length > 0 && !tables.some((t) => t.id === selectedSimId)) {
        setSelectedSimId(tables[0].id);
      }
    }
  }, [tables, dirty, selectedSimId]);

  const activeList = simulatorMode ? draftTables : tables;
  const selectedSimTable =
    activeList.find((t) => t.id === selectedSimId) || activeList[0] || null;

  // Capacity summary
  const totalSeats = activeList.reduce((sum, t) => sum + t.seats, 0);
  const occupiedTables = activeList.filter(
    (t) => Boolean(t.active_order) || t.status !== "available"
  );
  const occupiedSeats = occupiedTables.reduce((sum, t) => sum + t.seats, 0);
  const availableSeats = Math.max(0, totalSeats - occupiedSeats);

  function updateSimTable(
    tableId: string,
    patch: Partial<Pick<CafeTable, "seats" | "shape" | "pos_x" | "pos_y" | "status">>
  ) {
    setDraftTables((prev) =>
      prev.map((t) => (t.id === tableId ? { ...t, ...patch } : t))
    );
    setDirty(true);
  }

  function handleAutoArrange() {
    const cols = 3;
    setDraftTables((prev) =>
      prev.map((t, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        return {
          ...t,
          pos_x: 40 + col * 240,
          pos_y: 35 + row * 190,
        };
      })
    );
    setDirty(true);
  }

  async function handleSaveSimLayout() {
    setSaving(true);
    try {
      await onSaveLayout(
        draftTables.map((t) => ({
          id: t.id,
          pos_x: t.pos_x,
          pos_y: t.pos_y,
          seats: t.seats,
          shape: t.shape,
        }))
      );
      setDirty(false);
    } finally {
      setSaving(false);
    }
  }

  function handlePointerDown(e: React.PointerEvent, tbl: CafeTable) {
    if (!simulatorMode) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSelectedSimId(tbl.id);
    dragRef.current = {
      tableId: tbl.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: tbl.pos_x,
      origY: tbl.pos_y,
      moved: false,
    };
  }

  function handlePointerMove(e: React.PointerEvent) {
    const d = dragRef.current;
    if (!d || !simulatorMode) return;
    const dx = e.clientX - d.startClientX;
    const dy = e.clientY - d.startClientY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      d.moved = true;
    }
    const maxW = (canvasRef.current?.clientWidth || 860) - 210;
    const nextX = Math.max(10, Math.min(maxW, Math.round((d.origX + dx) / 10) * 10));
    const nextY = Math.max(10, Math.min(340, Math.round((d.origY + dy) / 10) * 10));

    setDraftTables((prev) =>
      prev.map((t) =>
        t.id === d.tableId ? { ...t, pos_x: nextX, pos_y: nextY } : t
      )
    );
    setDirty(true);
  }

  function handlePointerUp() {
    dragRef.current = null;
  }

  return (
    <div className="space-y-4">
      {/* Capacity & Simulator Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-gray-200 shadow-sm">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2 font-bold text-gray-800">
            <Armchair className="w-4 h-4 text-[#714B67]" />
            <span>
              Kapasitas {floorName}:{" "}
              <strong className="text-[#714B67]">{activeList.length} Meja</strong> •{" "}
              <strong className="text-[#017E84]">{totalSeats} Kursi</strong>
            </span>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-semibold">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              {availableSeats} Kursi Kosong
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-[#017E84] border border-teal-200">
              {occupiedSeats} Kursi Terisi
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isOffline}
            onClick={() => {
              if (simulatorMode && dirty) {
                setDraftTables(tables);
                setDirty(false);
              }
              setSimulatorMode((v) => !v);
            }}
            className={`btn-touch px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border ${
              simulatorMode
                ? "bg-amber-400 text-gray-950 border-amber-500 shadow"
                : "bg-purple-50 text-[#714B67] border-purple-200 hover:bg-purple-100"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {simulatorMode ? "Tutup Simulator Kursi & Meja" : "Simulator Kursi & Meja"}
          </button>
        </div>
      </div>

      {/* Interactive Simulator Inspector Panel */}
      {simulatorMode && selectedSimTable && (
        <div className="animate-fade-in-up bg-gradient-to-r from-[#2A1925] to-[#3B2336] text-white rounded-2xl p-4 shadow-lg border border-white/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="px-3 py-1 rounded-xl bg-amber-400 text-gray-950 font-extrabold text-xs">
                Meja {selectedSimTable.name}
              </span>
              <span className="text-xs text-purple-200 flex items-center gap-1">
                <Move className="w-3.5 h-3.5 text-amber-300" />
                Geser meja di denah atau atur kursi &amp; bentuk di sini
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAutoArrange}
                className="btn-touch px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Rapikan Posisi
              </button>

              {isAdmin && (
                <button
                  type="button"
                  disabled={saving || !dirty}
                  onClick={handleSaveSimLayout}
                  className="btn-touch px-4 py-1.5 rounded-xl bg-[#017E84] hover:bg-[#0299A0] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? "Menyimpan..." : "Simpan Denah & Kursi"}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/10 text-xs">
            {/* Seats Adjuster */}
            <div className="bg-white/10 rounded-xl p-2.5 flex items-center justify-between">
              <span className="font-semibold text-purple-100">Jumlah Kursi</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateSimTable(selectedSimTable.id, {
                      seats: Math.max(1, selectedSimTable.seats - 1),
                    })
                  }
                  className="btn-touch w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center font-bold"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-6 text-center font-extrabold text-sm text-amber-300">
                  {selectedSimTable.seats}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateSimTable(selectedSimTable.id, {
                      seats: Math.min(12, selectedSimTable.seats + 1),
                    })
                  }
                  className="btn-touch w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center font-bold"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Table Shape Selector */}
            <div className="bg-white/10 rounded-xl p-2.5 flex items-center justify-between gap-2">
              <span className="font-semibold text-purple-100">Bentuk</span>
              <div className="flex gap-1">
                {[
                  { id: "round", label: "Bulat" },
                  { id: "square", label: "Kotak" },
                  { id: "rect", label: "Panjang" },
                ].map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() =>
                      updateSimTable(selectedSimTable.id, {
                        shape: sh.id as CafeTable["shape"],
                      })
                    }
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                      selectedSimTable.shape === sh.id
                        ? "bg-amber-400 text-gray-950"
                        : "bg-white/10 text-white hover:bg-white/20"
                    }`}
                  >
                    {sh.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Status Simulator */}
            <div className="bg-white/10 rounded-xl p-2.5 flex items-center justify-between gap-2">
              <span className="font-semibold text-purple-100">Simulasi</span>
              <div className="flex gap-1">
                {[
                  { id: "available", label: "Kosong" },
                  { id: "occupied", label: "Terisi" },
                  { id: "needs_service", label: "Layanan" },
                ].map((st) => {
                  const curStatus = selectedSimTable.active_order
                    ? selectedSimTable.status === "needs_service"
                      ? "needs_service"
                      : "occupied"
                    : selectedSimTable.status;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      disabled={Boolean(selectedSimTable.active_order) && st.id === "available"}
                      onClick={() => {
                        updateSimTable(selectedSimTable.id, {
                          status: st.id as TableStatus,
                        });
                        onSimulateStatus(selectedSimTable.id, st.id as TableStatus);
                      }}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold transition disabled:opacity-40 ${
                        curStatus === st.id
                          ? "bg-[#017E84] text-white"
                          : "bg-white/10 text-white hover:bg-white/20"
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile/Tablet Responsive Table Cards (< md) */}
      <div className="md:hidden grid grid-cols-2 sm:grid-cols-3 gap-3">
        {activeList.map((tbl) => {
          const isOccupied = Boolean(tbl.active_order) || tbl.status === "occupied";
          const needsService = tbl.status === "needs_service";
          const effectiveStatus = needsService
            ? "needs_service"
            : isOccupied
            ? "occupied"
            : "available";
          const isSimSelected = simulatorMode && selectedSimTable?.id === tbl.id;

          return (
            <div
              key={tbl.id}
              onClick={() => {
                if (simulatorMode) {
                  setSelectedSimId(tbl.id);
                } else {
                  onSelectTable(tbl);
                }
              }}
              className={`menu-touch-card relative cursor-pointer rounded-2xl p-4 border-2 shadow-sm flex flex-col items-center justify-center text-center min-h-[140px] ${
                isSimSelected ? "ring-4 ring-amber-400" : ""
              } ${
                effectiveStatus === "needs_service"
                  ? "bg-amber-50 border-amber-500 text-amber-950"
                  : effectiveStatus === "occupied"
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

              {/* Mini Visual Chair Dots */}
              <div className="flex flex-wrap items-center justify-center gap-1 mt-1.5 max-w-[110px]">
                {Array.from({ length: tbl.seats }).map((_, i) => (
                  <span
                    key={i}
                    className={`w-2.5 h-2.5 rounded-sm border ${
                      effectiveStatus === "needs_service"
                        ? "bg-amber-400 border-amber-700"
                        : effectiveStatus === "occupied"
                        ? "bg-white/90 border-teal-900"
                        : "bg-emerald-100 border-emerald-500"
                    }`}
                  />
                ))}
              </div>

              <span
                className={`text-[11px] font-medium mt-1 ${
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

              {needsService && tbl.service_note && !simulatorMode && (
                <button
                  type="button"
                  onClick={(e) => onClearServiceCall(e, tbl.id)}
                  className="mt-1.5 text-[10px] bg-amber-600 text-white px-2.5 py-0.5 rounded-full"
                >
                  Selesai
                </button>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenQr(tbl);
                }}
                className={`absolute top-2 right-2 w-7 h-7 rounded-full border flex items-center justify-center ${
                  isOccupied && !needsService
                    ? "bg-white text-[#017E84] border-teal-200"
                    : "bg-gray-900 text-white border-gray-700"
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
              </button>

              {isOccupied && !transferSourceTable && !simulatorMode && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetTransferSource(tbl);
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

      {/* Visual Floor Plan Simulator Canvas (md+) */}
      <div className="hidden md:block bg-white rounded-2xl border border-gray-200 shadow-sm p-5 overflow-x-auto">
        <div
          ref={canvasRef}
          className={`relative min-w-[740px] h-[480px] rounded-2xl border-2 border-dashed overflow-hidden ${
            simulatorMode ? "border-amber-400 bg-amber-50/15" : "border-gray-200"
          }`}
          style={{
            backgroundImage: "radial-gradient(#cbd5e1 1.2px, transparent 1.2px)",
            backgroundSize: "24px 24px",
          }}
        >
          {/* Architectural Cafe Landmarks */}
          <div className="pointer-events-none absolute top-4 right-4 px-4 py-2.5 rounded-2xl bg-[#351F30]/90 text-white shadow-md flex items-center gap-2 text-xs font-bold border border-white/10">
            <Coffee className="w-4 h-4 text-amber-300" />
            <span>Barista &amp; Kasir Counter</span>
          </div>

          <div className="pointer-events-none absolute bottom-4 left-4 px-3.5 py-2 rounded-xl bg-gray-100/95 text-gray-600 border border-gray-300 flex items-center gap-1.5 text-[11px] font-bold">
            <DoorOpen className="w-3.5 h-3.5 text-[#714B67]" />
            <span>Pintu Masuk Tamu</span>
          </div>

          {activeList.map((tbl) => {
            const isOccupied = Boolean(tbl.active_order) || tbl.status === "occupied";
            const needsService = tbl.status === "needs_service";
            const effectiveStatus: TableStatus = needsService
              ? "needs_service"
              : isOccupied
              ? "occupied"
              : "available";

            const dims = getTableDimensions(tbl.shape);
            const pad = 26;
            const chairs = computeChairCoords(tbl.seats, tbl.shape);
            const isSimSelected = simulatorMode && selectedSimTable?.id === tbl.id;

            return (
              <div
                key={tbl.id}
                onPointerDown={(e) => handlePointerDown(e, tbl)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onClick={() => {
                  if (simulatorMode) {
                    setSelectedSimId(tbl.id);
                  } else {
                    onSelectTable(tbl);
                  }
                }}
                style={{
                  left: `${tbl.pos_x}px`,
                  top: `${tbl.pos_y}px`,
                  width: `${dims.w + pad * 2}px`,
                  height: `${dims.h + pad * 2}px`,
                }}
                className={`absolute select-none touch-none ${
                  simulatorMode ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                }`}
              >
                {/* Visual Chairs Around Table */}
                {chairs.map((coord, idx) => (
                  <ChairVisual key={idx} coord={coord} status={effectiveStatus} />
                ))}

                {/* Table Surface */}
                <div
                  style={{
                    left: `${pad}px`,
                    top: `${pad}px`,
                    width: `${dims.w}px`,
                    height: `${dims.h}px`,
                  }}
                  className={`menu-touch-card absolute flex flex-col items-center justify-center p-2.5 border-2 shadow-md ${
                    tbl.shape === "round" ? "rounded-full" : "rounded-2xl"
                  } ${isSimSelected ? "ring-4 ring-amber-400" : ""} ${
                    effectiveStatus === "needs_service"
                      ? "bg-amber-50 border-amber-500 text-amber-950"
                      : effectiveStatus === "occupied"
                      ? "bg-[#017E84] border-[#015d61] text-white"
                      : "bg-white border-emerald-500 text-gray-800 hover:bg-emerald-50/40"
                  }`}
                >
                  <div className="flex items-center gap-1 font-extrabold text-sm">
                    <span>{tbl.name}</span>
                    {needsService && (
                      <BellRing className="w-3.5 h-3.5 text-amber-600 animate-bounce" />
                    )}
                  </div>

                  <span
                    className={`text-[10px] font-semibold ${
                      isOccupied && !needsService ? "text-teal-100" : "text-gray-500"
                    }`}
                  >
                    {tbl.seats} Kursi
                  </span>

                  {tbl.active_order && (
                    <div
                      className={`mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        needsService
                          ? "bg-amber-200 text-amber-950"
                          : "bg-black/25 text-white"
                      }`}
                    >
                      {formatIDR(tbl.active_order.total)}
                    </div>
                  )}

                  {needsService && tbl.service_note && !simulatorMode && (
                    <button
                      type="button"
                      onClick={(e) => onClearServiceCall(e, tbl.id)}
                      className="mt-1 text-[9px] bg-amber-600 text-white px-2 py-0.5 rounded-full hover:bg-amber-700"
                      title={tbl.service_note}
                    >
                      Selesai
                    </button>
                  )}

                  {!simulatorMode && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenQr(tbl);
                      }}
                      title="Lihat QR Self-Ordering Meja"
                      className={`absolute -top-2 -right-2 w-6 h-6 rounded-full shadow border flex items-center justify-center ${
                        isOccupied && !needsService
                          ? "bg-white text-[#017E84] border-teal-200"
                          : "bg-gray-900 text-white border-gray-700"
                      }`}
                    >
                      <QrCode className="w-3 h-3" />
                    </button>
                  )}

                  {isOccupied && !transferSourceTable && !simulatorMode && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSetTransferSource(tbl);
                      }}
                      title="Pindah / Gabung meja ini"
                      className="absolute -bottom-2 -right-2 w-6 h-6 rounded-full bg-white text-gray-700 border border-gray-300 shadow flex items-center justify-center hover:bg-gray-100"
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
