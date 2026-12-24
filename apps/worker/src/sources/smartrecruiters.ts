import type { JobSource, SourceJob } from "./types";
import { politeDelay } from "./types";
import { fetchJson } from "./lib/scraper";
import { deriveCategories, type JobCategory } from "./lib/category";

// SmartRecruiters 通用适配器。公开接口：
//   GET https://api.smartrecruiters.com/v1/companies/<companyId>/postings?q=<关键词>&limit=100&offset=
// 返回 { totalFound, content:[{ id, name, releasedDate, location:{ fullLocation, city, country }, company:{ name } }] }。

export type SmartRecruitersOptions = {
  id: string;
  label: string;
  /** 公司标识，如 BoschGroup */
  company: string;
  category?: JobCategory;
  maxPages?: number;
};

type SrPosting = {
  id?: string;
  name?: string;
  releasedDate?: string;
  location?: { fullLocation?: string; city?: string; country?: string };
  company?: { name?: string };
};

const PAGE = 100;

export function makeSmartRecruitersSource(o: SmartRecruitersOptions): JobSource {
  const maxPages = o.maxPages ?? 3;
  return {
    id: o.id,
    label: o.label,
    category: o.category,
    async search(keyword: string): Promise<SourceJob[]> {
      const out: SourceJob[] = [];
      const seen = new Set<string>();
      for (let page = 0; page < maxPages; page++) {
        const url = new URL(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(o.company)}/postings`);
        url.searchParams.set("q", keyword);
        url.searchParams.set("limit", String(PAGE));
        url.searchParams.set("offset", String(page * PAGE));
        const data = await fetchJson<{ content?: SrPosting[] }>(url.toString());
        const posts = data.content ?? [];
        let added = 0;
        for (const p of posts) {
          if (!p.id || seen.has(p.id)) continue;
          seen.add(p.id);
          added++;
          const loc = p.location?.fullLocation || [p.location?.city, p.location?.country].filter(Boolean).join(", ");
          out.push({
            externalId: `${o.id}-${p.id}`,
            title: p.name ?? "(untitled)",
            company: p.company?.name ?? o.label,
            location: loc || undefined,
            url: `https://jobs.smartrecruiters.com/${encodeURIComponent(o.company)}/${p.id}`,
            publishedAt: p.releasedDate ? new Date(p.releasedDate) : undefined,
            categories: deriveCategories(`${p.name ?? ""} ${loc}`, o.category),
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
