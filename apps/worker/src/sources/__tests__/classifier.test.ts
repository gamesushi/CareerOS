import { describe, expect, it } from "vitest";
import { classifyCategories } from "../lib/category";
import { classifyRoles, deriveJobTags, detectExperience } from "../lib/taxonomy";

const cats = (t: string) => classifyCategories(t);

describe("品类：单词边界（不再子串误命中）", () => {
  it.each([
    ["Community Manager, Retail", "game"],
    ["Storage Platform Lead", "ai"],
    ["World Wide Sales Director", "ai"],
    ["Microsoft Partner Executive", "ai"],
    ["Seoul Office Coordinator", "tech"],
    ["Revenue Operations Analyst", "tech"],
    ["International Business Manager", "tech"],
  ])("%s 不应命中 %s", (t, c) => {
    expect(cats(t)).not.toContain(c);
  });

  it.each([
    ["Unity Gameplay Engineer", "game"],
    ["游戏数值策划", "game"],
    ["LLM Research Engineer", "ai"],
    ["大模型算法工程师", "ai"],
    ["Quantitative Trader", "finance"],
    ["风控策略", "finance"],
    ["Senior Backend Engineer", "tech"],
    ["iOS Engineer", "tech"],
    ["前端开发工程师", "tech"],
  ])("%s 应命中 %s", (t, c) => {
    expect(cats(t)).toContain(c);
  });

  it("非软件工程师不算技术", () => {
    expect(cats("Mechanical Engineer")).not.toContain("tech");
    expect(cats("Field Sales Engineer")).not.toContain("tech");
    expect(cats("商务开发经理")).not.toContain("tech");
  });

  it("AI 只看标题段：正文顺带提到不算", () => {
    expect(cats(`Operations Manager ${" ".repeat(120)} we use AI tools daily`)).not.toContain("ai");
  });

  it("无命中 → general", () => {
    expect(cats("Warehouse Associate")).toEqual(["general"]);
  });
});

describe("职种", () => {
  it("标题优先，正文只在标题无命中时兜底", () => {
    const t = deriveJobTags({ title: "Backend Engineer", snippet: "work with marketing and operations teams" });
    expect(t.roles).toContain("tech_backend");
    expect(t.roles).not.toContain("gen_marketing");
    expect(deriveJobTags({ title: "Associate", snippet: "负责用户运营" }).roles).toContain("gen_ops");
  });
  it.each([
    ["Senior HR Business Partner", "gen_hr"],
    ["Tax Accountant", "gen_finance"],
    ["Legal Counsel", "gen_legal"],
    ["Customer Success Manager", "gen_support"],
    ["供应链经理", "gen_supply"],
    ["Technical Program Manager", "gen_project"],
    ["Embedded Firmware Engineer", "hw_embedded"],
    ["3D Character Artist", "game_art"],
    ["Senior Product Designer", "gen_design"],
  ])("%s → %s", (t, r) => {
    expect(classifyRoles(t)).toContain(r);
  });
  it("Seoul / build 不再触发 SEO / UI", () => {
    expect(classifyRoles("Build Engineer in Seoul")).not.toContain("gen_marketing");
    expect(classifyRoles("Build Engineer in Seoul")).not.toContain("gen_design");
  });
});

describe("经验级别", () => {
  it("产品/项目/社区经理不是 lead", () => {
    for (const t of ["Product Manager", "Senior Project Manager", "Community Manager", "产品经理", "项目经理", "Account Manager"]) {
      expect(detectExperience(t, t)).not.toContain("lead");
    }
  });
  it.each(["Engineering Manager", "Director of Engineering", "Tech Lead", "研发总监", "Manager, Risk"])("%s 是 lead", (t) => {
    expect(detectExperience(t, t)).toContain("lead");
  });
  it("正文里的 leadership / senior stakeholders 不影响", () => {
    expect(detectExperience("Demonstrated leadership with senior stakeholders", "Software Engineer")).toEqual([]);
  });
  it("标题 senior / intern，年限看全文", () => {
    expect(detectExperience("x", "Senior Engineer")).toContain("senior");
    expect(detectExperience("x", "Software Engineer Intern")).toContain("junior");
    expect(detectExperience("需要 3-5年 经验", "后端工程师")).toContain("mid");
  });
});
