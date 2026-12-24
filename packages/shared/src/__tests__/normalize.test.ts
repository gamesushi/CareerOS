import { describe, it, expect } from "vitest";
import { normalizeSkill, normalizeCompany } from "../normalize";

// 集成测试：归一化是查重与匹配打分的共同基础（jobMatch 的技能命中直接依赖 normalizeSkill）。

describe("normalizeSkill · 别名归一 + 大小写/空白清洗", () => {
  it.each([
    ["JS", "javascript"],
    ["  TS  ", "typescript"],
    ["Postgres", "postgresql"],
    ["React.js", "react"],
    ["K8s", "kubernetes"],
    ["Node", "nodejs"],
    ["GCP", "google cloud"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeSkill(input)).toBe(expected);
  });

  it("未知技能：仅做小写+trim 透传，不误改", () => {
    expect(normalizeSkill("  GoLang ")).toBe("golang");
    expect(normalizeSkill("Rust")).toBe("rust");
  });
});

describe("normalizeCompany · 去公司后缀（中/英/日）", () => {
  it.each([
    ["腾讯有限公司", "腾讯"],
    ["Acme Inc.", "acme"],
    ["Globex Corp", "globex"],
    ["Initech LLC", "initech"],
    ["メルカリ株式会社", "メルカリ"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeCompany(input)).toBe(expected);
  });

  it("同一公司不同写法归一后一致（查重前提）", () => {
    expect(normalizeCompany("字节跳动有限公司")).toBe(normalizeCompany("字节跳动"));
  });
});

import { normalizeLooseDate } from "../extraction";
import { dateStr } from "../entities";

describe("日期整理与校验", () => {
  it("整理模型输出的宽松日期", () => {
    expect(normalizeLooseDate("2020.05")).toBe("2020-05");
    expect(normalizeLooseDate("2020/5/3")).toBe("2020-05-03");
    expect(normalizeLooseDate("2020年5月")).toBe("2020-05");
    expect(normalizeLooseDate("至今")).toBeNull();
    expect(normalizeLooseDate("present")).toBeNull();
    expect(normalizeLooseDate("2020-13")).toBe("2020");
    expect(normalizeLooseDate("随便")).toBeNull();
    expect(normalizeLooseDate(undefined)).toBeUndefined();
  });
  it("拒绝不存在的日期", () => {
    expect(dateStr.safeParse("2020-02-29").success).toBe(true);
    expect(dateStr.safeParse("2021-02-29").success).toBe(false);
    expect(dateStr.safeParse("2020-13-45").success).toBe(false);
  });
});
