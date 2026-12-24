// 简历生成与“岗位 → JD”转换的共用逻辑。
// 被 /resumes/generate、/discovered-jobs/[id]/import、/applications/[id]/tailor 复用，
// 保证从任何入口生成的简历行为一致（先查额度、入队失败回滚）。

import { prisma, type ResumeType } from "@careeros/db";
import { ApiError } from "@/lib/api";
import { aiQueue } from "@/lib/queue";
import { assertAiQuota } from "@/lib/tokens";
import { TYPE_DEFAULT_TEMPLATE } from "@/lib/pdf/template-meta";

const TYPE_LABEL: Record<string, string> = {
  zh: "中文简历",
  en: "English Resume",
  ja_shokumu: "職務経歴書",
  ja_rirekisho: "履歴書",
  cv: "CV",
};

/** 新建一份待生成的简历并入队。额度不足抛 402；队列不可用时删除空简历并抛 503。 */
export async function startResumeGeneration(
  userId: string,
  opts: { resumeType: ResumeType; templateId?: string; jdId?: string | null },
): Promise<{ resumeId: string }> {
  await assertAiQuota(userId, "resume_generate");

  let title = `通用 · ${TYPE_LABEL[opts.resumeType] ?? opts.resumeType}`;
  if (opts.jdId) {
    const jd = await prisma.jobDescription.findFirst({ where: { id: opts.jdId, userId } });
    if (!jd) throw new ApiError(404, "not_found", "JD 不存在");
    title = `${[jd.company, jd.title].filter(Boolean).join(" ") || "定向"} · ${TYPE_LABEL[opts.resumeType] ?? opts.resumeType}`;
  }

  const templateId = opts.templateId ?? "classic";
  const version = await prisma.resume.count({ where: { userId, title } });
  const resume = await prisma.resume.create({
    data: {
      userId,
      title,
      resumeType: opts.resumeType,
      version: version + 1,
      // 日文文书类型未显式选模板时强制专用模板
      templateId:
        templateId === "classic" && TYPE_DEFAULT_TEMPLATE[opts.resumeType]
          ? TYPE_DEFAULT_TEMPLATE[opts.resumeType]
          : templateId,
      resumeJson: {}, // 生成完成前为空，编辑器轮询
      jdId: opts.jdId ?? null,
      status: "draft",
    },
  });
  try {
    await aiQueue.add("resume_generate", { resumeId: resume.id }, { jobId: `resume-gen-${resume.id}` });
  } catch {
    // 队列不可用：删掉刚建的空简历，避免留下一条永远“生成中”的记录
    await prisma.resume.delete({ where: { id: resume.id } }).catch(() => {});
    throw new ApiError(503, "queue_unavailable", "后台服务暂不可用，请稍后再试");
  }
  return { resumeId: resume.id };
}

/** 发现的岗位 → JD（已导入过则直接返回已有 JD）。新建时入队解析，解析失败不影响用它生成简历。 */
export async function importDiscoveredJobAsJd(userId: string, discoveredJobId: string): Promise<{ jdId: string; created: boolean }> {
  const job = await prisma.discoveredJob.findFirst({ where: { id: discoveredJobId, userId } });
  if (!job) throw new ApiError(404, "not_found", "岗位不存在");
  if (job.jdId) return { jdId: job.jdId, created: false };

  const rawContent = [
    `职位：${job.title}`,
    job.company ? `公司：${job.company}` : "",
    job.location ? `地点：${job.location}` : "",
    job.salary ? `薪资：${job.salary}` : "",
    job.snippet ? `\n职责/要求：\n${job.snippet}` : "",
    `\n原始链接：${job.url}`,
  ]
    .filter(Boolean)
    .join("\n");

  const jd = await prisma.jobDescription.create({
    data: { userId, company: job.company, title: job.title, sourceUrl: job.url, rawContent, status: "pending" },
  });
  await prisma.discoveredJob.update({ where: { id: discoveredJobId }, data: { status: "imported", jdId: jd.id } });
  await aiQueue
    .add("jd_parse", { jdId: jd.id }, { jobId: `jd-parse-${jd.id}` })
    .catch(() => prisma.jobDescription.update({ where: { id: jd.id }, data: { status: "failed" } }));
  return { jdId: jd.id, created: true };
}

/** 按界面语言选默认简历类型 */
export function defaultResumeTypeFor(locale: string | null | undefined): ResumeType {
  if (locale === "ja") return "ja_shokumu";
  if (locale?.startsWith("zh")) return "zh";
  return "en";
}
