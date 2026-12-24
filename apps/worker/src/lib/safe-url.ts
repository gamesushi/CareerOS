// worker 侧防 SSRF：无头浏览器打开用户给的链接前先校验，渲染中再拦截发往内网的子请求。
import { lookup } from "node:dns/promises";
import { checkPublicUrlShape, isBlockedIp } from "@careeros/shared";

export async function isPublicUrl(raw: string): Promise<boolean> {
  const u = checkPublicUrlShape(raw);
  if (!u) return false;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = await lookup(host, { all: true, verbatim: true }).catch(() => []);
  return addrs.length > 0 && !addrs.some((a) => isBlockedIp(a.address));
}
