// Markdown 工作区的虚拟路径规则（纯函数，客户端与服务端共用）

export const MASTER_PATH = "03_主工作履历.md";
export const FACTS_PATH = "05_事实库.md";
export const FACTS_TEMPLATE = "# 事实库\n\n你在对话里确认过的事实，AI 写简历时只能用这里和简历里的内容。可以直接编辑、删除。\n\n";
export const MAX_FACTS_CHARS = 50_000;

export const FOLDERS = [
  { dir: "01_工作笔记", label: "工作笔记" },
  { dir: "02_历史报告与成果", label: "历史报告与成果" },
  { dir: "04_定制简历", label: "定制简历" },
] as const;

export const MAX_DOC_CHARS = 200_000;

/** 校验并规范化路径；非法返回 null。只允许：主履历，或三个文件夹下的单层 .md。 */
export function normalizePath(raw: string): string | null {
  const p = raw.trim().replace(/\\/g, "/").replace(/^\/+/, "");
  if (p === MASTER_PATH || p === FACTS_PATH) return p;
  const m = /^([^/]+)\/([^/]+)$/.exec(p);
  if (!m) return null;
  if (!FOLDERS.some((f) => f.dir === m[1])) return null;
  const name = m[2];
  if (!name.endsWith(".md") || name.length > 120 || name === ".md") return null;
  if (/[\u0000-\u001f<>:"|?*]/.test(name) || name.startsWith(".")) return null;
  return p;
}

/** 把任意文件名变成安全的 .md 文件名 */
export function toMdName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, "").replace(/[\u0000-\u001f<>:"|?*/\\]/g, "_").replace(/^\.+/, "").trim();
  return `${(base || "未命名").slice(0, 100)}.md`;
}

export const MASTER_TEMPLATE = `# 基本信息

- 姓名：
- 邮箱：
- 电话：
- 所在地：
- 求职方向：

## 核心能力

- 

## 工作经历

### 公司名｜职位｜2020.01 - 至今

- 做了什么、结果是什么（尽量带数字）

## 项目经验

### 项目名｜角色｜时间

- 

## 教育背景

### 学校｜专业｜学位｜时间
`;
