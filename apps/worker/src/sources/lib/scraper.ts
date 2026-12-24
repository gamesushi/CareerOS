// 可复用的抓取基础工具：统一的 fetch + 解析助手。
// 设计目标：新增站点时只需关心「如何把响应映射成 SourceJob」，
// 网络/编码/正则提取等脏活都收敛到这里。无第三方依赖（纯 Node fetch + 正则）。

import { UA } from "../types";

export type FetchOpts = {
  headers?: Record<string, string>;
  timeout?: number;
  method?: string;
  body?: string;
};

/** 取 JSON，非 2xx 抛错（由 watchPoll 捕获并记录）。 */
export async function fetchJson<T = unknown>(url: string, opts: FetchOpts = {}): Promise<T> {
  // 429（被限流）/ 503 时退避重试：先看 Retry-After，没有就 3s、6s。最多重试 2 次。
  // 大公司招聘站（如 Workday）对短时间连续请求会限流，不重试就整个来源当次失败。
  const MAX_RETRY = 2;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      method: opts.method ?? "GET",
      body: opts.body,
      headers: { "User-Agent": UA, Accept: "application/json", ...opts.headers },
      signal: AbortSignal.timeout(opts.timeout ?? 20_000),
    });
    if ((res.status === 429 || res.status === 503) && attempt < MAX_RETRY) {
      const ra = Number(res.headers.get("retry-after"));
      const waitMs = Number.isFinite(ra) && ra > 0 ? Math.min(ra, 15) * 1000 : 3000 * 2 ** attempt;
      await res.body?.cancel().catch(() => {});
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }
    if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
    return (await res.json()) as T;
  }
}

/** 取 HTML 文本。 */
export async function fetchHtml(url: string, opts: FetchOpts = {}): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": UA,
      Accept: "text/html,application/xhtml+xml",
      ...opts.headers,
    },
    signal: AbortSignal.timeout(opts.timeout ?? 20_000),
  });
  if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
  return await res.text();
}

/** HTML/富文本 → 纯文本（去标签、去实体、压缩空白）。 */
export function stripHtml(s?: string): string {
  return (s ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * 在 HTML 中按正则提取所有「第一个捕获组」内容（防御式，无匹配返回空数组）。
 * 自动保证全局标志并防止零宽匹配死循环。
 */
export function extractAll(re: RegExp, html: string): string[] {
  const out: string[] = [];
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  let m: RegExpExecArray | null;
  while ((m = g.exec(html)) !== null) {
    if (m[1] !== undefined) out.push(m[1].trim());
    if (g.lastIndex === m.index) g.lastIndex++;
  }
  return out;
}
