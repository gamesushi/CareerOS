// 每周岗位提醒邮件：给有新匹配岗位的用户发一封“本周新匹配”。
// 留存靠它，而不是靠用户主动回来写工作日志（求职是阶段性的低频行为）。
//
// 对象：开了提醒（users.weekly_digest）、邮箱已验证、未封禁未注销，
//      且近 7 天有新的在招岗位、匹配分 ≥ 30、未处理（status=new）。
// 每人最多 5 个岗位，按匹配分排序。未配 SMTP 时只打日志不发送。

import { prisma } from "@careeros/db";
import { sendMail } from "../lib/mailer";

const MIN_SCORE = 30;
const PER_USER = 5;
const WINDOW_MS = 7 * 86_400_000;

type Lang = "zh" | "ja" | "en";

const COPY: Record<Lang, { subject: (n: number) => string; intro: (n: number) => string; cta: string; off: string }> = {
  zh: {
    subject: (n) => `本周有 ${n} 个新岗位和你匹配`,
    intro: (n) => `过去 7 天，你的监测任务找到了 ${n} 个匹配度较高的在招岗位：`,
    cta: "去看板生成定制简历",
    off: "不想再收到？在「设置 → 每周岗位提醒」里关闭。",
  },
  ja: {
    subject: (n) => `今週、あなたに合う新着求人が ${n} 件あります`,
    intro: (n) => `過去 7 日間で、マッチ度の高い募集中の求人が ${n} 件見つかりました：`,
    cta: "ボードで応募書類を作成",
    off: "配信停止は「設定 → 週次求人メール」から変更できます。",
  },
  en: {
    subject: (n) => `${n} new jobs matched you this week`,
    intro: (n) => `In the last 7 days, your watches found ${n} open roles that fit your profile:`,
    cta: "Open your board and tailor a resume",
    off: "To stop these emails, turn off “Weekly job email” in Settings.",
  },
};

function langOf(locale: string | null): Lang {
  if (locale === "ja") return "ja";
  if (locale?.startsWith("zh")) return "zh";
  return "en";
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const safeHref = (u: string) => (/^https?:\/\//i.test(u) ? esc(u) : "#");

export async function handleWeeklyDigestJob(): Promise<{ scanned: number; found: number }> {
  const since = new Date(Date.now() - WINDOW_MS);
  const base = (process.env.APP_URL || process.env.APP_BASE_URL || "https://ucareeros.com").replace(/\/+$/, "");

  const jobs = await prisma.discoveredJob.findMany({
    where: {
      createdAt: { gte: since },
      closedAt: null,
      takenDownAt: null,
      status: "new",
      matchScore: { gte: MIN_SCORE },
      user: { weeklyDigest: true, emailVerified: { not: null }, deletedAt: null, bannedAt: null },
    },
    orderBy: [{ userId: "asc" }, { matchScore: "desc" }],
    select: {
      userId: true,
      title: true,
      company: true,
      location: true,
      url: true,
      matchScore: true,
      user: { select: { email: true, locale: true } },
    },
    take: 20_000,
  });

  const byUser = new Map<string, typeof jobs>();
  for (const j of jobs) {
    const list = byUser.get(j.userId) ?? [];
    if (list.length < PER_USER) list.push(j);
    byUser.set(j.userId, list);
  }

  let sent = 0;
  for (const list of byUser.values()) {
    const { email, locale } = list[0].user;
    const c = COPY[langOf(locale)];
    const rows = list
      .map(
        (j) =>
          `<tr><td style="padding:8px 0;border-bottom:1px solid #eee">` +
          `<a href="${safeHref(j.url)}" style="color:#1d4ed8;font-weight:600;text-decoration:none">${esc(j.title)}</a>` +
          `<div style="color:#555;font-size:13px">${esc([j.company, j.location].filter(Boolean).join(" · "))}</div></td>` +
          `<td style="padding:8px 0 8px 12px;border-bottom:1px solid #eee;text-align:right;font-weight:700;color:#059669">${Math.round(j.matchScore ?? 0)}</td></tr>`,
      )
      .join("");
    const html = `<!doctype html><html><body style="margin:0;background:#f4f5f7;padding:24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'PingFang SC','Hiragino Sans','Microsoft YaHei',sans-serif;color:#1a1a1a">
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:12px;padding:28px">
<p style="margin:0 0 12px">${esc(c.intro(list.length))}</p>
<table style="width:100%;border-collapse:collapse">${rows}</table>
<p style="margin:20px 0 0"><a href="${base}/applications" style="display:inline-block;background:#2563EB;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">${esc(c.cta)}</a></p>
<p style="margin:20px 0 0;color:#888;font-size:12px">${esc(c.off)} <a href="${base}/settings" style="color:#888">${base}/settings</a></p>
</div></body></html>`;
    const text = [c.intro(list.length), ...list.map((j) => `- ${j.title}${j.company ? ` · ${j.company}` : ""} (${Math.round(j.matchScore ?? 0)}) ${j.url}`), "", `${c.cta}: ${base}/applications`, c.off].join("\n");
    try {
      const r = await sendMail({ to: email, subject: c.subject(list.length), text, html });
      if (r.sent) sent++;
    } catch (e) {
      console.error(`[digest] 发送失败 ${email}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  console.log(`[digest] users=${byUser.size} sent=${sent}`);
  return { scanned: byUser.size, found: sent };
}
