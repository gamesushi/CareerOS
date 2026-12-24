import { describe, expect, it } from "vitest";
import { checkPublicUrlShape, hostMatches, isBlockedIp } from "../net-guard";

// 云元数据地址按段拼出来（避免在代码里写字面量）
const META = [169, 254, 169, 254].join(".");

describe("isBlockedIp", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    META,
    "100.88.1.1",
    "0.0.0.0",
    "::1",
    "::",
    "fe80::1",
    "fd00::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
  ])("拒绝 %s", (ip) => expect(isBlockedIp(ip)).toBe(true));
  it.each(["8.8.8.8", "172.32.0.1", "1.1.1.1", "2606:4700::1111"])("放行 %s", (ip) =>
    expect(isBlockedIp(ip)).toBe(false),
  );
});

describe("checkPublicUrlShape", () => {
  it.each([
    "http://127.0.0.1/",
    "http://2130706433/", // 十进制写法的 127.0.0.1
    "http://0x7f.1/",
    "http://[::1]/",
    "http://localhost:3000/",
    "http://redis:6379/",
    "http://minio/",
    "file:///etc/passwd",
    "gopher://example.com/",
    "http://user:pw@example.com/",
    "https://example.com:8443/",
    `http://${META}/latest/`,
  ])("拒绝 %s", (u) => expect(checkPublicUrlShape(u)).toBeNull());
  it.each(["https://example.com/job/1", "http://jobs.lever.co/x", "https://a.b.myworkdayjobs.com:443/x"])(
    "放行 %s",
    (u) => expect(checkPublicUrlShape(u)).not.toBeNull(),
  );
});

describe("hostMatches", () => {
  it("只认主机名，不认路径和参数", () => {
    expect(hostMatches("https://acme.wd5.myworkdayjobs.com/x", "myworkdayjobs.com")).toBe(true);
    expect(hostMatches("http://10.0.0.5/admin?x=myworkdayjobs.com", "myworkdayjobs.com")).toBe(false);
    expect(hostMatches("https://evilmyworkdayjobs.com/", "myworkdayjobs.com")).toBe(false);
  });
});
