import { describe, expect, it } from "vitest";
import { WATCH_SOURCES, SELECTABLE_WATCH_SOURCES } from "../watch";

describe("WATCH_SOURCES", () => {
  it("id 不重复", () => {
    const ids = WATCH_SOURCES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("中、日、美都有足够多的可选来源", () => {
    const n = (r: string) => SELECTABLE_WATCH_SOURCES.filter((s) => s.region === r).length;
    expect(n("china")).toBeGreaterThanOrEqual(12);
    expect(n("japan")).toBeGreaterThanOrEqual(10);
    expect(n("usa")).toBeGreaterThanOrEqual(80);
  });
});
