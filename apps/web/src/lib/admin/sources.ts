import { prisma } from "@careeros/db";
import { WATCH_SOURCES, SOURCE_REGIONS } from "@careeros/shared";

// 来源健康：把 WATCH_SOURCES 的元信息和 source_health 表合并，供管理后台展示、用户端标灰。

/** 连续失败多少次算"暂时不可用"（与 worker 的 BROKEN_AFTER 保持一致）。 */
export const BROKEN_AFTER = 3;

export type SourceStatus = "broken" | "warning" | "ok" | "unknown";

export type SourceHealthRow = {
  id: string;
  label: string;
  region: string;
  status: SourceStatus;
  consecutiveFailures: number;
  lastOkAt: Date | null;
  lastFailAt: Date | null;
  lastError: string | null;
  lastCount: number | null;
  lastProbeAt: Date | null;
};

export function statusOf(consecutiveFailures: number | undefined, hasRow: boolean): SourceStatus {
  if (!hasRow) return "unknown";
  if ((consecutiveFailures ?? 0) >= BROKEN_AFTER) return "broken";
  if ((consecutiveFailures ?? 0) > 0) return "warning";
  return "ok";
}

const ORDER: Record<SourceStatus, number> = { broken: 0, warning: 1, unknown: 2, ok: 3 };

export async function listSourceHealthStatus(): Promise<SourceHealthRow[]> {
  const rows = await prisma.sourceHealth.findMany();
  const byId = new Map(rows.map((r) => [r.sourceId, r]));
  const regionLabel = new Map(SOURCE_REGIONS.map((r) => [r.id as string, r.label]));
  return WATCH_SOURCES.map((s) => {
    const r = byId.get(s.id);
    return {
      id: s.id,
      label: s.label,
      region: regionLabel.get(s.region) ?? s.region,
      status: statusOf(r?.consecutiveFailures, !!r),
      consecutiveFailures: r?.consecutiveFailures ?? 0,
      lastOkAt: r?.lastOkAt ?? null,
      lastFailAt: r?.lastFailAt ?? null,
      lastError: r?.lastError ?? null,
      lastCount: r?.lastCount ?? null,
      lastProbeAt: r?.lastProbeAt ?? null,
    };
  }).sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.consecutiveFailures - a.consecutiveFailures || a.id.localeCompare(b.id));
}

/** 暂时不可用的来源 id（用户端选来源时标灰）。 */
export async function listBrokenSourceIds(): Promise<string[]> {
  const rows = await prisma.sourceHealth.findMany({
    where: { consecutiveFailures: { gte: BROKEN_AFTER } },
    select: { sourceId: true },
  });
  return rows.map((r) => r.sourceId);
}
