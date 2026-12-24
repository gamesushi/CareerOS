import { afterEach, describe, expect, it, vi } from "vitest";
import { WATCH_SOURCES } from "@careeros/shared";
import { CATALOG } from "../catalog";
import { makeWorkdaySource, parseWorkdayPostedOn } from "../workday";

describe("来源目录 catalog", () => {
  it("每个来源都登记在共享的 WATCH_SOURCES 里，地区和行业一致", () => {
    for (const c of CATALOG) {
      const meta = WATCH_SOURCES.find((s) => s.id === c.source.id);
      expect(meta, `${c.source.id} 没登记到 WATCH_SOURCES`).toBeTruthy();
      expect(meta!.region).toBe(c.region);
      expect([...meta!.industries]).toEqual(c.industries);
    }
  });
  it("id 不重复", () => {
    const ids = CATALOG.map((c) => c.source.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("parseWorkdayPostedOn", () => {
  const now = new Date("2026-12-25T00:00:00Z");
  it("解析相对日期", () => {
    expect(parseWorkdayPostedOn("Posted Today", now)?.getTime()).toBe(now.getTime());
    expect(parseWorkdayPostedOn("Posted Yesterday", now)?.toISOString()).toBe("2026-12-24T00:00:00.000Z");
    expect(parseWorkdayPostedOn("Posted 3 Days Ago", now)?.toISOString()).toBe("2026-12-22T00:00:00.000Z");
    expect(parseWorkdayPostedOn("Posted 30+ Days Ago", now)?.toISOString()).toBe("2026-11-25T00:00:00.000Z");
    expect(parseWorkdayPostedOn("随便", now)).toBeUndefined();
  });
});

describe("Workday 适配器", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("把接口返回映射成岗位，并按 JR 编号去重翻页", async () => {
    const page = (n: number) => ({
      total: 45,
      jobPostings: Array.from({ length: 20 }, (_, i) => ({
        title: `Engineer ${n * 20 + i}`,
        externalPath: `/job/Tokyo/Engineer_JR-${n * 20 + i}`,
        locationsText: "Tokyo",
        postedOn: "Posted Today",
        bulletFields: [`JR-${n * 20 + i}`],
      })),
    });
    const calls: number[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: { body: string }) => {
        const body = JSON.parse(init.body);
        calls.push(body.offset);
        const n = body.offset / 20;
        const data = n < 2 ? page(n) : { total: 45, jobPostings: page(2).jobPostings.slice(0, 5) };
        return new Response(JSON.stringify(data), { status: 200 });
      }),
    );
    const src = makeWorkdaySource({ id: "t", label: "T", tenant: "t", wd: 1, site: "Site" });
    const jobs = await src.search("engineer");
    expect(jobs).toHaveLength(45);
    expect(calls).toEqual([0, 20, 40]);
    expect(jobs[0].url).toBe("https://t.wd1.myworkdayjobs.com/Site/job/Tokyo/Engineer_JR-0");
    expect(jobs[0].externalId).toBe("t-JR-0");
  });

  it("429 会退避重试，不直接失败", async () => {
    let n = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        n++;
        if (n === 1) return new Response("", { status: 429, headers: { "retry-after": "0" } });
        return new Response(JSON.stringify({ total: 0, jobPostings: [] }), { status: 200 });
      }),
    );
    const src = makeWorkdaySource({ id: "t", label: "T", tenant: "t", wd: 1, site: "Site" });
    const jobs = await src.search("x");
    expect(jobs).toEqual([]);
    expect(n).toBe(2);
  });
});
