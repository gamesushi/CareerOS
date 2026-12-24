import { z } from "zod";
import { prisma, type ResumeType } from "@careeros/db";
import { handler, ok, parseBody, requireUser, ApiError } from "@/lib/api";
import { aiQueue } from "@/lib/queue";
import { assertAiQuota } from "@/lib/tokens";
import { TYPE_DEFAULT_TEMPLATE } from "@/lib/pdf/template-meta";

const deriveInput = z.object({
  targetType: z.enum(["zh", "en", "ja_shokumu", "ja_rirekisho"] as const),
  title: z.string().min(1).max(160).optional(),
  templateId: z.string().optional(),
});

export const POST = handler(async (req, { params }) => {
  const { userId } = await requireUser();
  const { id } = await params;
  const { targetType, title, templateId } = await parseBody(req, deriveInput);

  const sourceResume = await prisma.resume.findFirst({
    where: { id, userId, deletedAt: null },
  });
  if (!sourceResume) throw new ApiError(404, "not_found", "源简历不存在");
  // 源简历还没生成好就衍生，worker 只能拿占位内容（"Applicant"）凑数，必须拦住
  const src = sourceResume.resumeJson as Record<string, unknown> | null;
  if (!src || Object.keys(src).length === 0) {
    throw new ApiError(409, "source_not_ready", "源简历还没有生成完成，请稍后再试");
  }
  await assertAiQuota(userId, "resume_generate");

  const defaultTitle = `${sourceResume.title} (${targetType})`;
  const finalTitle = title || defaultTitle;
  const finalTemplateId =
    templateId || TYPE_DEFAULT_TEMPLATE[targetType] || sourceResume.templateId || "classic";

  const newResume = await prisma.resume.create({
    data: {
      userId,
      title: finalTitle,
      resumeType: targetType as ResumeType,
      templateId: finalTemplateId,
      sourceResumeId: sourceResume.id,
      jdId: sourceResume.jdId,
      resumeJson: {},
      status: "draft",
    },
  });

  try {
    await aiQueue.add(
      "resume_derive",
      {
        resumeId: newResume.id,
        sourceResumeId: sourceResume.id,
        targetType,
      },
      { jobId: `resume-derive-${newResume.id}` },
    );
  } catch {
    await prisma.resume.delete({ where: { id: newResume.id } }).catch(() => {});
    throw new ApiError(503, "queue_unavailable", "后台服务暂不可用，请稍后再试");
  }

  return ok({ resumeId: newResume.id }, 202);
});
