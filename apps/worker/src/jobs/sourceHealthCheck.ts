// 来源体检：每 6 小时对每个来源取一页，写入 source_health。
// 目的：来源改版 / 被拦 / 接口下线后，在用户发现"怎么一直没新岗位"之前就能标出来。
//
// 约束：
//  - 跳过需要无头浏览器的来源（慢、占内存，体检不值得）；
//  - 来源之间间隔 2 秒，单个来源最多等 45 秒——大公司招聘站（如 Workday）对短时间连续请求会限流；
//  - 在独立的 health 队列里跑，不占用监测轮询的 worker。

import { WATCH_SOURCES } from "@careeros/shared";
import { SOURCES } from "../sources";
import { recordSourceResult } from "../lib/sourceHealth";

/** 需要无头浏览器的来源，体检时跳过。 */
export const BROWSER_SOURCE_IDS = new Set([
  "boss", "indeed", "indeed-global", "kuro", "mihoyo", "pingan", "efund", "cmb", "liepin",
]);

const PROBE_TIMEOUT_MS = 45_000;
const GAP_MS = 2_000;

const regionOf = new Map<string, string>(WATCH_SOURCES.map((s) => [s.id, s.region]));

/** 体检用的通用关键词：要足够宽，保证正常来源一定有结果。 */
export function probeKeywordFor(sourceId: string): string {
  return regionOf.get(sourceId) === "china" ? "工程师" : "engineer";
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`体检超时（${ms / 1000}s）`)), ms);
    p.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });
}

export async function handleSourceHealthCheckJob(): Promise<{ checked: number; failed: number; skipped: number }> {
  let checked = 0;
  let failed = 0;
  let skipped = 0;
  for (const [id, source] of Object.entries(SOURCES)) {
    if (BROWSER_SOURCE_IDS.has(id)) {
      skipped++;
      continue;
    }
    try {
      const jobs = await withTimeout(
        source.fetchAll ? source.fetchAll() : source.search(probeKeywordFor(id)),
        PROBE_TIMEOUT_MS,
      );
      await recordSourceResult(id, "probe", { ok: true, count: jobs.length });
      checked++;
    } catch (e) {
      await recordSourceResult(id, "probe", { ok: false, error: e instanceof Error ? e.message : String(e) });
      failed++;
    }
    await new Promise((r) => setTimeout(r, GAP_MS));
  }
  console.log(`[health] 体检完成 checked=${checked} failed=${failed} skipped=${skipped}`);
  return { checked, failed, skipped };
}
