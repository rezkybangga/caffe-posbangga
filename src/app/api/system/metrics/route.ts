import { NextResponse } from "next/server";
import os from "node:os";

export const dynamic = "force-dynamic";

let prevCpuTimes: { idle: number; total: number } | null = null;

function readCpuUsagePercent(): number {
  const cpus = os.cpus();
  if (!cpus || cpus.length === 0) return 0;

  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.idle +
      cpu.times.irq;
  }

  if (prevCpuTimes) {
    const idleDiff = idle - prevCpuTimes.idle;
    const totalDiff = total - prevCpuTimes.total;
    prevCpuTimes = { idle, total };
    if (totalDiff > 0) {
      const pct = ((totalDiff - idleDiff) / totalDiff) * 100;
      return Math.min(100, Math.max(1, Math.round(pct)));
    }
  }

  prevCpuTimes = { idle, total };
  const load = os.loadavg()[0] || 0;
  if (load > 0) {
    return Math.min(100, Math.max(1, Math.round((load / cpus.length) * 100)));
  }
  const usageRatio = total > 0 ? ((total - idle) / total) * 100 : 8;
  return Math.min(100, Math.max(1, Math.round(usageRatio)));
}

export async function GET() {
  const cpuPercent = readCpuUsagePercent();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = Math.max(0, totalMem - freeMem);
  const memPercent =
    totalMem > 0 ? Math.min(100, Math.round((usedMem / totalMem) * 100)) : 0;
  const appRssMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
  const usedGb = (usedMem / (1024 * 1024 * 1024)).toFixed(1);
  const totalGb = (totalMem / (1024 * 1024 * 1024)).toFixed(1);

  return NextResponse.json({
    cpuPercent,
    memPercent,
    appRssMb,
    usedGb,
    totalGb,
    cores: os.cpus()?.length || 1,
    serverTime: new Date().toISOString(),
  });
}
