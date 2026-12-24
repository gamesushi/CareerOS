import type { JobSource, SourceJob } from "./types";
import { politeDelay } from "./types";
import { fetchJson } from "./lib/scraper";
import { deriveCategories } from "./lib/category";

// 中国大厂官网招聘（公开 JSON 接口，候选人在官网搜索时浏览器调用的同一个）。
// 这些接口不需要登录、Cookie 或签名；低频、只读、分页有上限。
// 官网改版后接口可能变化——来源健康检查（lib/sourceHealth）会在连续失败时标出来。

const MAX_PAGES = 4;

type Page<T> = { items: T[]; hasMore: boolean };

/** 通用翻页：fetchPage(pageIndex 从 1 开始) → 一页数据；按 id 去重，页内无新增就停。 */
async function paginate<T>(
  fetchPage: (page: number) => Promise<Page<T>>,
  idOf: (t: T) => string,
  map: (t: T) => SourceJob,
): Promise<SourceJob[]> {
  const out: SourceJob[] = [];
  const seen = new Set<string>();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { items, hasMore } = await fetchPage(page);
    let added = 0;
    for (const it of items) {
      const id = idOf(it);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      added++;
      out.push(map(it));
    }
    if (!hasMore || added === 0) break;
    await politeDelay();
  }
  return out;
}

const names = (xs?: { name?: string | null }[] | null) => (xs ?? []).map((x) => x?.name).filter(Boolean).join("、");

// ---------- 美团 ----------
type MeituanJob = {
  jobUnionId?: string;
  name?: string;
  cityList?: { name?: string }[];
  department?: { name?: string }[];
  jobDuty?: string;
  jobFamilyGroup?: string;
  refreshTime?: number;
};

export const meituanSource: JobSource = {
  id: "meituan",
  label: "美团",
  async search(keyword) {
    const PAGE = 50;
    return paginate<MeituanJob>(
      async (page) => {
        const d = await fetchJson<{ data?: { list?: MeituanJob[] } }>("https://zhaopin.meituan.com/api/official/job/getJobList", {
          method: "POST",
          headers: { "Content-Type": "application/json", Referer: "https://zhaopin.meituan.com/web/position" },
          body: JSON.stringify({
            page: { pageNo: page, pageSize: PAGE },
            jobShareType: "1",
            keywords: keyword,
            cityList: [],
            department: [],
            jfJgList: [],
            jobType: [{ code: "3", subCode: [] }],
            typeCode: [],
            specialCode: [],
          }),
        });
        const items = d.data?.list ?? [];
        return { items, hasMore: items.length >= PAGE };
      },
      (j) => j.jobUnionId ?? "",
      (j) => ({
        externalId: `meituan-${j.jobUnionId}`,
        title: j.name ?? "(untitled)",
        company: "美团",
        location: names(j.cityList) || undefined,
        url: `https://zhaopin.meituan.com/web/position/detail?jobUnionId=${j.jobUnionId}&highlightType=social`,
        snippet: j.jobDuty?.slice(0, 500),
        publishedAt: j.refreshTime ? new Date(j.refreshTime) : undefined,
        categories: deriveCategories(`${j.name ?? ""} ${j.jobFamilyGroup ?? ""} ${names(j.department)}`),
        raw: j,
      }),
    );
  },
};

// ---------- 网易（全公司，含游戏、云音乐、有道等） ----------
type NeteaseJob = {
  id?: number;
  name?: string;
  firstPostTypeName?: string;
  firstDepName?: string;
  productName?: string;
  workPlaceNameList?: string[];
  updateTime?: number;
  description?: string;
};

export const neteaseHrSource: JobSource = {
  id: "netease_hr",
  label: "网易（全部业务）",
  async search(keyword) {
    const PAGE = 50;
    return paginate<NeteaseJob>(
      async (page) => {
        const d = await fetchJson<{ data?: { list?: NeteaseJob[] } }>("https://hr.163.com/api/hr163/position/queryPage", {
          method: "POST",
          headers: { "Content-Type": "application/json", Referer: "https://hr.163.com/job-list.html" },
          body: JSON.stringify({ currentPage: page, pageSize: PAGE, keyword }),
        });
        const items = d.data?.list ?? [];
        return { items, hasMore: items.length >= PAGE };
      },
      (j) => (j.id != null ? String(j.id) : ""),
      (j) => ({
        externalId: `netease_hr-${j.id}`,
        title: j.name ?? "(untitled)",
        company: j.productName ? `网易 · ${j.productName}` : "网易",
        location: j.workPlaceNameList?.join("、") || undefined,
        url: `https://hr.163.com/job-detail.html?id=${j.id}&lang=zh`,
        snippet: j.description?.slice(0, 500),
        publishedAt: j.updateTime ? new Date(j.updateTime) : undefined,
        categories: deriveCategories(`${j.name ?? ""} ${j.firstPostTypeName ?? ""} ${j.productName ?? ""}`),
        raw: j,
      }),
    );
  },
};

// ---------- 百度 ----------
type BaiduJob = {
  postId?: string;
  name?: string;
  orgName?: string;
  postType?: string;
  workPlace?: string;
  publishDate?: string;
  updateDate?: string;
  workContent?: string;
};

export const baiduSource: JobSource = {
  id: "baidu",
  label: "百度",
  async search(keyword) {
    const PAGE = 20; // 百度接口 pageSize 最大 20，超过会返回 status=fail
    return paginate<BaiduJob>(
      async (page) => {
        const body = new URLSearchParams({
          recruitType: "SOCIAL",
          pageSize: String(PAGE),
          curPage: String(page),
          keyWord: keyword,
        }).toString();
        const d = await fetchJson<{ status?: string; message?: string; data?: { list?: BaiduJob[] } }>("https://talent.baidu.com/httservice/getPostListNew", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: "https://talent.baidu.com/jobs/social-list" },
          body,
        });
        // 参数不合法时接口返回 200 + status=fail；不能当成"没有岗位"，要报错让健康检查看到
        if (d.status && d.status !== "ok") throw new Error(`baidu API ${d.status}: ${d.message ?? ""}`);
        const items = d.data?.list ?? [];
        return { items, hasMore: items.length >= PAGE };
      },
      (j) => j.postId ?? "",
      (j) => ({
        externalId: `baidu-${j.postId}`,
        title: j.name ?? "(untitled)",
        company: "百度",
        location: j.workPlace || undefined,
        url: `https://talent.baidu.com/jobs/detail/SOCIAL/${j.postId}`,
        snippet: j.workContent?.slice(0, 500),
        publishedAt: j.publishDate ? new Date(j.publishDate) : undefined,
        categories: deriveCategories(`${j.name ?? ""} ${j.postType ?? ""} ${j.orgName ?? ""}`),
        raw: j,
      }),
    );
  },
};

// ---------- 小红书 ----------
type XhsJob = {
  positionId?: number;
  positionName?: string;
  workplace?: string;
  publishTime?: string;
  duty?: string;
  recruitStatus?: string;
};

export const xiaohongshuSource: JobSource = {
  id: "xiaohongshu",
  label: "小红书",
  async search(keyword) {
    const PAGE = 50;
    return paginate<XhsJob>(
      async (page) => {
        const d = await fetchJson<{ data?: { list?: XhsJob[] } }>("https://job.xiaohongshu.com/websiterecruit/position/pageQueryPosition", {
          method: "POST",
          headers: { "Content-Type": "application/json", Referer: "https://job.xiaohongshu.com/" },
          body: JSON.stringify({ pageNum: page, pageSize: PAGE, recruitType: "social", positionName: keyword }),
        });
        const items = (d.data?.list ?? []).filter((j) => !j.recruitStatus || j.recruitStatus === "in_recruitment");
        return { items, hasMore: (d.data?.list ?? []).length >= PAGE };
      },
      (j) => (j.positionId != null ? String(j.positionId) : ""),
      (j) => ({
        externalId: `xiaohongshu-${j.positionId}`,
        title: j.positionName ?? "(untitled)",
        company: "小红书",
        location: j.workplace || undefined,
        url: `https://job.xiaohongshu.com/social/position/${j.positionId}`,
        snippet: j.duty?.slice(0, 500),
        publishedAt: j.publishTime ? new Date(j.publishTime) : undefined,
        categories: deriveCategories(`${j.positionName ?? ""}`),
        raw: j,
      }),
    );
  },
};
