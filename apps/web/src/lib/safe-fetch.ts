// 服务端抓取用户给的链接时用这个，防 SSRF：
// - 只允许 http(s) + 默认端口，拒绝内网 / 回环 / 元数据地址（DNS 解析后再查一次）
// - 重定向手动跟随，每一跳都重新校验
// - 限制响应体大小
// 残余风险：DNS 重绑定（校验与连接之间解析结果变化）。如需彻底防住，抓取应放到无内网权限的出口。

import { lookup } from "node:dns/promises";
import { checkPublicUrlShape, isBlockedIp } from "@careeros/shared";

export class UnsafeUrlError extends Error {
  constructor(message = "unsafe_url") {
    super(message);
  }
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  const u = checkPublicUrlShape(raw);
  if (!u) throw new UnsafeUrlError("链接不合法或指向内网地址");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = await lookup(host, { all: true, verbatim: true }).catch(() => {
    throw new UnsafeUrlError("无法解析链接的域名");
  });
  if (addrs.length === 0 || addrs.some((a) => isBlockedIp(a.address))) {
    throw new UnsafeUrlError("链接指向内网地址，已拒绝");
  }
  return u;
}

type SafeFetchOptions = {
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
};

/** 安全抓取文本。返回 { ok, status, text, finalUrl }；网络错误抛出原始异常，地址不安全抛 UnsafeUrlError。 */
export async function safeFetchText(
  raw: string,
  { headers, timeoutMs = 15_000, maxBytes = 2 * 1024 * 1024, maxRedirects = 5 }: SafeFetchOptions = {},
): Promise<{ ok: boolean; status: number; text: string; finalUrl: string }> {
  const signal = AbortSignal.timeout(timeoutMs);
  let current = raw;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const u = await assertPublicUrl(current);
    const res = await fetch(u, { headers, signal, redirect: "manual" });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      await res.body?.cancel().catch(() => {});
      if (!loc) return { ok: false, status: res.status, text: "", finalUrl: u.toString() };
      current = new URL(loc, u).toString();
      continue;
    }
    const text = await readCapped(res, maxBytes);
    return { ok: res.ok, status: res.status, text, finalUrl: u.toString() };
  }
  throw new UnsafeUrlError("重定向次数过多");
}

async function readCapped(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      chunks.push(value.subarray(0, value.byteLength - (total - maxBytes)));
      await reader.cancel().catch(() => {});
      break;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
