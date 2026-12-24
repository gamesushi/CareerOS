// 防 SSRF 的纯函数部分（无 node 依赖，前后端都能 import）。
// 真正的 DNS 解析和抓取在 apps/web/src/lib/safe-fetch.ts 与 apps/worker/src/lib/safe-url.ts。

function parseIpv4(s: string): number[] | null {
  const parts = s.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return nums;
}

function isPrivateIpv4(n: number[]): boolean {
  const [a, b] = n;
  return (
    a === 0 || // 0.0.0.0/8
    a === 10 || // 10/8
    a === 127 || // 回环
    (a === 100 && b >= 64 && b <= 127) || // CGNAT 100.64/10（Tailscale 等也用）
    (a === 169 && b === 254) || // link-local，含云元数据 169.254.169.254
    (a === 172 && b >= 16 && b <= 31) || // 172.16/12
    (a === 192 && b === 168) || // 192.168/16
    (a === 192 && b === 0 && n[2] === 0) || // 192.0.0/24
    (a === 198 && (b === 18 || b === 19)) || // 基准测试网段
    a >= 224 // 组播 + 保留
  );
}

/** 判断一个 IP 字面量是否属于不允许服务端访问的地址（私网 / 回环 / 链路本地 / 元数据 / 保留）。非 IP 返回 false。 */
export function isBlockedIp(ip: string): boolean {
  const v4 = parseIpv4(ip);
  if (v4) return isPrivateIpv4(v4);
  const s = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (!s.includes(":")) return false;
  if (s === "::" || s === "::1") return true;
  // IPv4 映射地址 ::ffff:a.b.c.d
  const mapped = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isBlockedIp(mapped[1]);
  // ::ffff:7f00:1 这类十六进制映射，一律拒绝
  if (s.startsWith("::ffff:")) return true;
  const first = parseInt(s.split(":")[0] || "0", 16);
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 唯一本地
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 链路本地
  if ((first & 0xff00) === 0xff00) return true; // 组播
  return false;
}

/**
 * 校验 URL 的形状：只允许 http(s)、默认端口、无账号密码，主机名不能是内网 IP 或 localhost 类名字。
 * 返回解析后的 URL；不合法时返回 null。DNS 层面的校验需在 node 侧再做一次。
 */
export function checkPublicUrlShape(raw: string): URL | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== "80" && u.port !== "443") return null;
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return null;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return null;
  }
  // 不带点的主机名多半是容器/内网服务名（redis、minio、postgres）
  if (!host.includes(".") && !host.includes(":")) return null;
  if (isBlockedIp(host)) return null;
  return u;
}

/** 主机名是否属于某个域（等于该域或是其子域）。用来替代 url.includes("xxx.com") 这种可被绕过的判断。 */
export function hostMatches(raw: string, domain: string): boolean {
  try {
    const host = new URL(raw).hostname.toLowerCase();
    const d = domain.toLowerCase();
    return host === d || host.endsWith("." + d);
  } catch {
    return false;
  }
}
