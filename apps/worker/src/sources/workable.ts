import type { JobSource, SourceJob } from "./types";
import { fetchJson, stripHtml } from "./lib/scraper";
import { deriveCategories, type JobCategory } from "./lib/category";

// Workable 通用适配器（日本不少公司用，如 Mercari）。公开接口：
//   GET https://apply.workable.com/api/v1/widget/accounts/<account>
// 一次返回该公司全部在招岗位，所以是整板抓取（fetchAll）。

export type WorkableOptions = {
  id: string;
  label: string;
  /** Workable 账号名，如 mercari */
  account: string;
  category?: JobCategory;
};

type WkJob = {
  title?: string;
  shortcode?: string;
  url?: string;
  shortlink?: string;
  published_on?: string;
  created_at?: string;
  country?: string;
  city?: string;
  state?: string;
  department?: string;
  description?: string;
};

export function makeWorkableSource(o: WorkableOptions): JobSource {
  const fetchAll = async (): Promise<SourceJob[]> => {
    const data = await fetchJson<{ jobs?: WkJob[] }>(
      `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(o.account)}`,
    );
    return (data.jobs ?? [])
      .filter((j) => j.shortcode)
      .map((j) => {
        const loc = [j.city, j.state, j.country].filter(Boolean).join(", ");
        const when = j.published_on || j.created_at;
        return {
          externalId: `${o.id}-${j.shortcode}`,
          title: j.title ?? "(untitled)",
          company: o.label,
          location: loc || undefined,
          url: j.url || j.shortlink || `https://apply.workable.com/j/${j.shortcode}`,
          snippet: stripHtml(j.description).slice(0, 500) || undefined,
          publishedAt: when ? new Date(when) : undefined,
          categories: deriveCategories(`${j.title ?? ""} ${j.department ?? ""}`, o.category),
          raw: j,
        };
      });
  };
  return { id: o.id, label: o.label, category: o.category, fetchAll, search: fetchAll };
}
