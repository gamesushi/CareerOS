"use client";

import { toast } from "sonner";

export async function api<T = unknown>(
  path: string,
  options?: RequestInit & { silent?: boolean },
): Promise<T | null> {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
  } catch {
    // 网络断开 / 服务不可达：和接口报错一样返回 null，
    // 否则调用方的 await 会抛出，“提交中”“运行中”这类状态永远不复位，按钮卡死
    if (!options?.silent) toast.error(isZh() ? "网络连接失败，请检查网络后重试" : "Network error. Check your connection and try again.");
    return null;
  }
  if (!res.ok) {
    let message = isZh() ? `请求失败（${res.status}）` : `Request failed (${res.status})`;
    try {
      const body = await res.json();
      message = body?.error?.message ?? message;
    } catch {
      /* keep default */
    }
    if (!options?.silent) toast.error(message);
    return null;
  }
  return (await res.json().catch(() => ({}))) as T;
}

// 客户端兜底文案按页面语言选中英文（完整 i18n 在各页面里做）
function isZh(): boolean {
  return typeof document !== "undefined" && document.documentElement.lang.toLowerCase().startsWith("zh");
}

export const fmtDate = (d: string | Date | null | undefined) =>
  d ? new Date(d).toISOString().slice(0, 10) : "";

export const fmtRange = (start: string | Date, end?: string | Date | null) =>
  `${fmtDate(start).slice(0, 7)} ~ ${end ? fmtDate(end).slice(0, 7) : "至今"}`;
