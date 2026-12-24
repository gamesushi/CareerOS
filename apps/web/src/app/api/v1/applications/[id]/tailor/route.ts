import { z } from "zod";
import { prisma } from "@careeros/db";
import { handler, ok, parseBody, requireUser, ApiError } from "@/lib/api";
import { importDiscoveredJobAsJd, startResumeGeneration } from "@/lib/resume-generation";
import { aiQueue } from "@/lib/queue";
import { assertAiQuota } from "@/lib/tokens";

// 看板卡片上的“生成定制简历”：岗位 → JD（没有就自动建）→ 按 JD 生成简历 → 关联到这条申请。
// 这是主循环“发现 → 定制简历 → 投递”里最关键的一步，旧版要在四个页面之间手动走完。
const input = z.object({
  resumeType: z.enum(["zh", "en", "ja_shokumu", "ja_rirekisho", "cv"]).default("zh"),
});

export const POST = handler(async (req, { params }) => {
  const { userId } = await requireUser();
  const { id } = await params;
  const { resumeType } = await parseBody(req, input);
  const app = await prisma.application.findFirst({ where: { id, userId } });
  if (!app) throw new ApiError(404, "not_found", "申请不存在");
  // 先查额度，不够就什么都不建
  await assertAiQuota(userId, "resume_generate");

  let jdId = app.jdId;
  if (jdId) {
    const jd = await prisma.jobDescription.findFirst({ where: { id: jdId, userId }, select: { id: true } });
    if (!jd) jdId = null;
  }
  if (!jdId && app.discoveredJobId) {
    jdId = (await importDiscoveredJobAsJd(userId, app.discoveredJobId).catch(() => null))?.jdId ?? null;
  }
  if (!jdId) {
    // 手动录入、没有 JD 正文的申请：用已知信息建一个简版 JD，生成时至少能对准职位和公司
    const rawContent = [`职位：${app.title}`, app.company ? `公司：${app.company}` : "", app.url ? `原始链接：${app.url}` : ""]
      .filter(Boolean)
      .join("\n");
    const jd = await prisma.jobDescription.create({
      data: { userId, title: app.title, company: app.company, sourceUrl: app.url, rawContent, status: "pending" },
    });
    jdId = jd.id;
    await aiQueue
      .add("jd_parse", { jdId: jd.id }, { jobId: `jd-parse-${jd.id}` })
      .catch(() => prisma.jobDescription.update({ where: { id: jd.id }, data: { status: "failed" } }));
  }

  const { resumeId } = await startResumeGeneration(userId, { resumeType, jdId });
  await prisma.application.update({ where: { id }, data: { jdId, resumeId } });
  return ok({ resumeId, jdId }, 202);
});
