import type { JobSource, SourceJob } from "./types";
import { politeDelay } from "./types";
import { fetchJson } from "./lib/scraper";
import { deriveCategories, type JobCategory } from "./lib/category";

// Workday 通用适配器（大公司招聘站最常见的 ATS：NVIDIA、Salesforce、Adobe、Sony、日立……）。
// 公开接口（候选人在官网搜索时浏览器调用的同一个）：
//   POST https://<tenant>.wd<n>.myworkdayjobs.com/wday/cxs/<tenant>/<site>/jobs
//   body { appliedFacets:{}, limit:20, offset, searchText }
// 返回 { total, jobPostings:[{ title, externalPath, locationsText, postedOn, bulletFields:[jobId,...] }] }。
// limit 超过 20 会被服务端拒绝，所以固定 20 一页。
// 按关键词服务端搜索（大公司几千个岗位，不整板抓）；每个关键词最多翻 MAX_PAGES 页。

export type WorkdayOptions = {
  id: string;
  label: string;
  tenant: string;
  /** 主机里的 wd 编号，如 nvidia.wd5.myworkdayjobs.com 的 5 */
  wd: number;
  /** 招聘站名，URL 路径第一段，如 NVIDIAExternalCareerSite */
  site: string;
  category?: JobCategory;
  maxPages?: number;
};

type WdPosting = {
  title?: string;
  externalPath?: string;
  locationsText?: string;
  postedOn?: string;
  bulletFields?: string[];
};

const PAGE = 20;

/** "Posted Today" / "Posted Yesterday" / "Posted 3 Days Ago" / "Posted 30+ Days Ago" → 日期（粗略） */
export function parseWorkdayPostedOn(s: string | undefined, now = new Date()): Date | undefined {
  if (!s) return undefined;
  const t = s.toLowerCase();
  const day = 86_400_000;
  if (t.includes("today")) return new Date(now.getTime());
  if (t.includes("yesterday")) return new Date(now.getTime() - day);
  const m = t.match(/(\d+)\+?\s*days?\s*ago/);
  if (m) return new Date(now.getTime() - Number(m[1]) * day);
  return undefined;
}

export function makeWorkdaySource(o: WorkdayOptions): JobSource {
  const host = `https://${o.tenant}.wd${o.wd}.myworkdayjobs.com`;
  const api = `${host}/wday/cxs/${o.tenant}/${o.site}/jobs`;
  const maxPages = o.maxPages ?? 5;

  return {
    id: o.id,
    label: o.label,
    category: o.category,
    async search(keyword: string): Promise<SourceJob[]> {
      const out: SourceJob[] = [];
      const seen = new Set<string>();
      for (let page = 0; page < maxPages; page++) {
        const data = await fetchJson<{ total?: number; jobPostings?: WdPosting[] }>(api, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ appliedFacets: {}, limit: PAGE, offset: page * PAGE, searchText: keyword }),
        });
        const posts = data.jobPostings ?? [];
        let added = 0;
        for (const p of posts) {
          if (!p.externalPath) continue;
          const key = p.bulletFields?.[0] || p.externalPath;
          const externalId = `${o.id}-${key}`;
          if (seen.has(externalId)) continue;
          seen.add(externalId);
          added++;
          const text = `${p.title ?? ""} ${p.locationsText ?? ""}`;
          out.push({
            externalId,
            title: p.title ?? "(untitled)",
            company: o.label,
            location: p.locationsText,
            url: `${host}/${o.site}${p.externalPath}`,
            publishedAt: parseWorkdayPostedOn(p.postedOn),
            categories: deriveCategories(text, o.category),
            raw: p,
          });
        }
        if (posts.length < PAGE || added === 0) break;
        await politeDelay();
      }
      return out;
    },
  };
}
