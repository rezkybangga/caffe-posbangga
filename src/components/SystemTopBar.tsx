"use client";

import { useEffect, useState } from "react";
import { Activity, CalendarClock, Cpu } from "lucide-react";

interface Metrics {
  cpuPercent: number;
  memPercent: number;
  appRssMb: number;
  usedGb: string;
  totalGb: string;
  cores: number;
}

export function SystemTopBar({ dark = false }: { dark?: boolean }) {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const clockTimer = setInterval(() => {
      setNow(new Date());
    }, 1000);

    async function fetchMetrics() {
      try {
        const res = await fetch("/api/system/metrics", { cache: "no-store" });
        if (res.ok) {
          setMetrics(await res.json());
        }
      } catch {
        // ignore when offline
      }
    }

    fetchMetrics();
    const metricTimer = setInterval(fetchMetrics, 5000);

    return () => {
      clearInterval(clockTimer);
      clearInterval(metricTimer);
    };
  }, []);

  const formattedDate = now
    ? now.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "-";

  const formattedTime = now
    ? now.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "--:--:--";

  return (
    <div
      className={`no-print w-full border-b px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs ${
        dark
          ? "bg-[#1f212b] border-white/10 text-gray-200"
          : "bg-white border-gray-200 text-gray-700"
      }`}
    >
      {/* CPU & Memory Usage */}
      <div className="flex flex-wrap items-center gap-3 sm:gap-5">
        <div className="flex items-center gap-2">
          <Cpu
            className={`w-3.5 h-3.5 ${
              dark ? "text-amber-300" : "text-[#714B67]"
            }`}
          />
          <span className="font-semibold">CPU:</span>
          <span className="font-mono font-bold">
            {metrics ? `${metrics.cpuPercent}%` : "..."}
          </span>
          <div
            className={`w-16 h-1.5 rounded-full overflow-hidden ${
              dark ? "bg-white/10" : "bg-gray-200"
            }`}
          >
            <div
              className="h-full bg-[#714B67] transition-all duration-500"
              style={{ width: `${metrics?.cpuPercent ?? 0}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Activity
            className={`w-3.5 h-3.5 ${
              dark ? "text-teal-300" : "text-[#017E84]"
            }`}
          />
          <span className="font-semibold">Usage:</span>
          <span className="font-mono font-bold">
            {metrics
              ? `${metrics.memPercent}% (${metrics.appRssMb} MB)`
              : "..."}
          </span>
          <div
            className={`w-16 h-1.5 rounded-full overflow-hidden ${
              dark ? "bg-white/10" : "bg-gray-200"
            }`}
          >
            <div
              className="h-full bg-[#017E84] transition-all duration-500"
              style={{ width: `${metrics?.memPercent ?? 0}%` }}
            />
          </div>
        </div>
      </div>

      {/* Real-time Clock & Date */}
      <div className="flex items-center gap-2 font-medium">
        <CalendarClock
          className={`w-3.5 h-3.5 ${
            dark ? "text-emerald-300" : "text-emerald-700"
          }`}
        />
        <span>{formattedDate}</span>
        <span
          className={`font-mono font-bold px-2 py-0.5 rounded-md ${
            dark
              ? "bg-white/10 text-white"
              : "bg-gray-100 text-gray-900 border border-gray-200"
          }`}
        >
          {formattedTime}
        </span>
      </div>
    </div>
  );
}

export function AppFooter({ dark = false }: { dark?: boolean }) {
  return (
    <footer
      className={`no-print w-full border-t px-4 sm:px-6 py-3 text-center text-xs ${
        dark
          ? "bg-[#181920] border-white/10 text-gray-400"
          : "bg-white/80 border-gray-200 text-gray-500"
      }`}
    >
      <span>
        Aplikasi dibuat oleh{" "}
        <strong className={dark ? "text-amber-300" : "text-[#714B67]"}>
          qtechnology
        </strong>
      </span>
    </footer>
  );
}
