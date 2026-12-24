import { describe, expect, it } from "vitest";
import { nextHealth } from "../sourceHealth";

describe("nextHealth", () => {
  it("真实抓取空结果不算失败", () => {
    const n = nextHealth({ consecutiveFailures: 0, baselineCount: 300 }, "run", { ok: true, count: 0 });
    expect(n.failed).toBe(false);
  });
  it("体检空结果、但之前有过岗位 → 失败", () => {
    const n = nextHealth({ consecutiveFailures: 1, baselineCount: 300 }, "probe", { ok: true, count: 0 });
    expect(n.failed).toBe(true);
    expect(n.consecutiveFailures).toBe(2);
  });
  it("体检空结果、从没见过岗位 → 不算失败（可能本来就没有）", () => {
    const n = nextHealth(null, "probe", { ok: true, count: 0 });
    expect(n.failed).toBe(false);
  });
  it("抛错 → 连续失败 +1", () => {
    expect(nextHealth({ consecutiveFailures: 2, baselineCount: 0 }, "run", { ok: false, error: "HTTP 500" }).consecutiveFailures).toBe(3);
  });
  it("成功后清零，体检更新基线，真实抓取不更新基线", () => {
    expect(nextHealth({ consecutiveFailures: 5, baselineCount: 10 }, "probe", { ok: true, count: 50 })).toMatchObject({ failed: false, consecutiveFailures: 0, baselineCount: 50 });
    expect(nextHealth({ consecutiveFailures: 5, baselineCount: 10 }, "run", { ok: true, count: 999 }).baselineCount).toBe(10);
  });
});
