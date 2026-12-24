// 岗位来源健康记录。纯判定函数 + 落库，判定函数可单测。
//
// 两种结果来源：
//  - "run"：用户监测任务真实抓取。空结果很常见（关键词没匹配到），不算失败；只有抛错才算。
//  - "probe"：每 6 小时的体检，用固定的通用关键词。之前见过岗位（baseline > 0）却突然返回 0 条，
//    说明来源多半改版或被拦，算失败——这是"悄悄失效"的唯一信号。

import { prisma } from "@careeros/db";

export type HealthKind = "run" | "probe";
export type HealthResult = { ok: true; count: number } | { ok: false; error: string };

/** 连续失败多少次算"暂时不可用"（用户端标灰、管理后台置顶）。 */
export const BROKEN_AFTER = 3;

export type HealthRow = {
  consecutiveFailures: number;
  baselineCount: number;
};

export type HealthUpdate = {
  failed: boolean;
  error?: string;
  consecutiveFailures: number;
  baselineCount: number;
};

/** 根据上一次的状态和这次结果，算出新的状态（纯函数）。 */
export function nextHealth(prev: HealthRow | null, kind: HealthKind, r: HealthResult): HealthUpdate {
  const prevFails = prev?.consecutiveFailures ?? 0;
  const baseline = prev?.baselineCount ?? 0;

  if (!r.ok) {
    return { failed: true, error: r.error, consecutiveFailures: prevFails + 1, baselineCount: baseline };
  }
  if (kind === "probe" && r.count === 0 && baseline > 0) {
    return {
      failed: true,
      error: `体检返回 0 条（之前最多 ${baseline} 条），疑似改版或被拦截`,
      consecutiveFailures: prevFails + 1,
      baselineCount: baseline,
    };
  }
  return {
    failed: false,
    consecutiveFailures: 0,
    // 只有体检更新基线：真实抓取是按用户关键词搜的，条数不能代表来源规模
    baselineCount: kind === "probe" ? Math.max(baseline, r.count) : baseline,
  };
}

export async function recordSourceResult(sourceId: string, kind: HealthKind, r: HealthResult): Promise<void> {
  try {
    const prev = await prisma.sourceHealth.findUnique({
      where: { sourceId },
      select: { consecutiveFailures: true, baselineCount: true },
    });
    const n = nextHealth(prev, kind, r);
    const now = new Date();
    const count = r.ok ? r.count : undefined;
    await prisma.sourceHealth.upsert({
      where: { sourceId },
      create: {
        sourceId,
        lastOkAt: n.failed ? null : now,
        lastFailAt: n.failed ? now : null,
        lastError: n.failed ? n.error?.slice(0, 500) : null,
        lastCount: count ?? null,
        baselineCount: n.baselineCount,
        consecutiveFailures: n.consecutiveFailures,
        lastProbeAt: kind === "probe" ? now : null,
      },
      update: {
        ...(n.failed
          ? { lastFailAt: now, lastError: n.error?.slice(0, 500) }
          : { lastOkAt: now, lastError: null }),
        ...(count !== undefined ? { lastCount: count } : {}),
        baselineCount: n.baselineCount,
        consecutiveFailures: n.consecutiveFailures,
        ...(kind === "probe" ? { lastProbeAt: now } : {}),
      },
    });
  } catch (e) {
    // 健康记录失败不能影响抓取本身
    console.warn("[sourceHealth] 记录失败", sourceId, e instanceof Error ? e.message : e);
  }
}
