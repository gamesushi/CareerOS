// 2026-12 来源扩充：大公司官网招聘（通用 ATS 适配器 + 中国大厂官网接口）。
// 每一项的 region / industries 要同步登记到 packages/shared 的 WATCH_SOURCES（用户在监测页按它筛选来源），
// __tests__/catalog.test.ts 会检查两边是否一致。
// 选站依据与探测结果见 docs/sources-2026-12/来源分析与改造报告.md。

import type { JobSource } from "./types";
import type { SourceIndustry, SourceRegion } from "@careeros/shared";
import { makeWorkdaySource, type WorkdayOptions } from "./workday";
import { makeSmartRecruitersSource } from "./smartrecruiters";
import { makeWorkableSource } from "./workable";
import { makeGreenhouseSource } from "./greenhouse";
import { amazonUsSource, amazonJpSource } from "./amazon";
import { meituanSource, neteaseHrSource, baiduSource, xiaohongshuSource } from "./cnCompanies";

export type CatalogEntry = {
  source: JobSource;
  region: SourceRegion;
  industries: SourceIndustry[];
};

const wd = (
  o: Omit<WorkdayOptions, "category">,
  region: SourceRegion,
  industries: SourceIndustry[],
): CatalogEntry => ({ source: makeWorkdaySource(o), region, industries });

export const CATALOG: CatalogEntry[] = [
  // ---- 美国大公司（Workday）----
  wd({ id: "nvidia", label: "NVIDIA", tenant: "nvidia", wd: 5, site: "NVIDIAExternalCareerSite" }, "usa", ["tech", "ai"]),
  wd({ id: "salesforce", label: "Salesforce", tenant: "salesforce", wd: 12, site: "External_Career_Site" }, "usa", ["tech"]),
  wd({ id: "adobe", label: "Adobe", tenant: "adobe", wd: 5, site: "external_experienced" }, "usa", ["tech", "design"]),
  wd({ id: "workday", label: "Workday", tenant: "workday", wd: 5, site: "Workday" }, "usa", ["tech"]),
  wd({ id: "intel", label: "Intel", tenant: "intel", wd: 1, site: "External" }, "usa", ["tech"]),
  wd({ id: "micron", label: "Micron", tenant: "micron", wd: 1, site: "External" }, "usa", ["tech"]),
  wd({ id: "hp", label: "HP", tenant: "hp", wd: 5, site: "ExternalCareerSite" }, "usa", ["tech"]),
  wd({ id: "zoom", label: "Zoom", tenant: "zoom", wd: 5, site: "Zoom" }, "usa", ["tech"]),
  wd({ id: "paypal", label: "PayPal", tenant: "paypal", wd: 1, site: "jobs" }, "usa", ["finance", "internet"]),
  wd({ id: "mastercard", label: "Mastercard", tenant: "mastercard", wd: 1, site: "CorporateCareers" }, "usa", ["finance"]),
  wd({ id: "capitalone", label: "Capital One", tenant: "capitalone", wd: 12, site: "Capital_One" }, "usa", ["finance"]),
  wd({ id: "target", label: "Target", tenant: "target", wd: 5, site: "targetcareers" }, "usa", ["ecommerce"]),
  wd({ id: "nike", label: "Nike", tenant: "nike", wd: 1, site: "nke" }, "usa", ["ecommerce"]),
  wd({ id: "motorola", label: "Motorola Solutions", tenant: "motorolasolutions", wd: 5, site: "Careers" }, "usa", ["tech"]),
  wd({ id: "broadcom", label: "Broadcom", tenant: "broadcom", wd: 1, site: "External_Career" }, "usa", ["tech"]),
  wd({ id: "ebay", label: "eBay", tenant: "ebay", wd: 5, site: "apply" }, "usa", ["ecommerce", "internet"]),
  wd({ id: "3m", label: "3M", tenant: "3m", wd: 1, site: "Search" }, "usa", ["general"]),
  wd({ id: "boeing", label: "Boeing", tenant: "boeing", wd: 1, site: "EXTERNAL_CAREERS" }, "usa", ["general"]),
  // ---- 日本大公司（Workday）----
  wd({ id: "sony", label: "索尼集团", tenant: "sonyglobal", wd: 1, site: "SonyGlobalCareers" }, "japan", ["tech", "game", "media"]),
  wd({ id: "hitachi", label: "日立", tenant: "hitachi", wd: 1, site: "hitachi" }, "japan", ["tech"]),
  // ---- 日本：Workable / Greenhouse ----
  {
    source: makeWorkableSource({ id: "mercari", label: "Mercari", account: "mercari" }),
    region: "japan",
    industries: ["internet", "ecommerce"],
  },
  {
    source: makeGreenhouseSource({ id: "paypay", label: "PayPay", board: "paypay" }),
    region: "japan",
    industries: ["finance", "internet"],
  },
  // ---- 欧洲大公司 / 游戏（SmartRecruiters）----
  {
    source: makeSmartRecruitersSource({ id: "bosch", label: "Bosch", company: "BoschGroup" }),
    region: "other",
    industries: ["tech", "general"],
  },
  {
    source: makeSmartRecruitersSource({ id: "ubisoft", label: "Ubisoft", company: "Ubisoft2", category: "game" }),
    region: "other",
    industries: ["game"],
  },
  // ---- 亚马逊官网（按国家）----
  { source: amazonUsSource, region: "usa", industries: ["tech", "ecommerce", "internet"] },
  { source: amazonJpSource, region: "japan", industries: ["tech", "ecommerce", "internet"] },
  // ---- 中国大厂官网 ----
  { source: meituanSource, region: "china", industries: ["internet", "ecommerce"] },
  { source: neteaseHrSource, region: "china", industries: ["internet", "game", "media"] },
  { source: baiduSource, region: "china", industries: ["internet", "ai", "tech"] },
  { source: xiaohongshuSource, region: "china", industries: ["internet", "social"] },
];
