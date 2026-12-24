import type { JobSource, SourceJob } from "./types";
import { politeDelay } from "./types";
import { fetchJson } from "./lib/scraper";
import { deriveCategories } from "./lib/category";

// 亚马逊官网招聘（amazon.jobs）。公开 JSON 接口：
//   GET https://www.amazon.jobs/en/search.json?base_query=<关键词>&country[]=JPN&offset=&result_limit=
// 国家码：USA / JPN / CHN。全球岗位上万，所以按关键词 + 国家搜，每个关键词最多翻 MAX_PAGES 页。

type AmzJob = {
  id_icims?: string;
  id?: string;
  title?: string;
  job_path?: string;
  normalized_location?: string;
  location?: string;
  posted_date?: string;
  company_name?: string;
  description_short?: string;
};

const PAGE = 50;
const MAX_PAGES = 4;

function makeAmazon(id: string, label: string, country: string): JobSource {
  return {
    id,
    label,
    async search(keyword: string): Promise<SourceJob[]> {
      const out: SourceJob[] = [];
      const seen = new Set<string>();
      for (let page = 0; page < MAX_PAGES; page++) {
        const url = new URL("https://www.amazon.jobs/en/search.json");
        url.searchParams.set("base_query", keyword);
        // 注意：country[]=XXX 不会过滤，必须是 country=XXX（实测）
        url.searchParams.set("country", country);
        url.searchParams.set("offset", String(page * PAGE));
        url.searchParams.set("result_limit", String(PAGE));
        url.searchParams.set("sort", "recent");
        const data = await fetchJson<{ jobs?: AmzJob[] }>(url.toString());
        const jobs = data.jobs ?? [];
        let added = 0;
        for (const j of jobs) {
          const key = j.id_icims || j.id;
          if (!key || seen.has(key)) continue;
          seen.add(key);
          added++;
          const loc = j.normalized_location || j.location;
          out.push({
            externalId: `${id}-${key}`,
            title: j.title ?? "(untitled)",
            company: j.company_name ?? "Amazon",
            location: loc,
            url: j.job_path ? `https://www.amazon.jobs${j.job_path}` : `https://www.amazon.jobs/en/jobs/${key}`,
            snippet: j.description_short?.replace(/<[^>]+>/g, " ").slice(0, 500),
            publishedAt: j.posted_date ? new Date(j.posted_date) : undefined,
            categories: deriveCategories(`${j.title ?? ""} ${loc ?? ""}`),
            raw: j,
          });
        }
        if (jobs.length < PAGE || added === 0) break;
        await politeDelay();
      }
      return out;
    },
  };
}

export const amazonUsSource = makeAmazon("amazon_us", "Amazon 美国", "USA");
export const amazonJpSource = makeAmazon("amazon_jp", "Amazon 日本", "JPN");
