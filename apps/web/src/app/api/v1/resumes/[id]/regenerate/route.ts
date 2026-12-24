import { prisma } from "@careeros/db";
import { handler, ok, requireUser, ApiError } from "@/lib/api";
import { aiQueue } from "@/lib/queue";
import { assertAiQuota } from "@/lib/tokens";

// 重新生成：生成失败 / 超时的简历，原地重新入队（衍生版走 resume_derive，其余走 resume_generate）。
export const POST = handler(async (_req, { params }) => {
  const { userId } = await requireUser();
  const { id } = await params;
  const resume = await prisma.resume.findFirst({ where: { id, userId, deletedAt: null } });
  if (!resume) throw new ApiError(404, "not_found", "简历不存在");

  const running = await prisma.aiRun.findFirst({
    where: {
      userId,
      kind: "resume_generate",
      status: { in: ["running", "queued"] },
      inputRef: { path: ["resumeId"], equals: id },
      createdAt: { gt: new Date(Date.now() - 15 * 60 * 1000) },
    },
  });
  if (running) throw new ApiError(409, "already_running", "正在生成中，请稍候");

  await assertAiQuota(userId, "resume_generate");

  const jobId = `resume-regen-${id}-${Date.now()}`;
  try {
    if (resume.sourceResumeId) {
      const src = await prisma.resume.findFirst({ where: { id: resume.sourceResumeId, userId, deletedAt: null } });
      const srcJson = src?.resumeJson as Record<string, unknown> | null;
      if (!src || !srcJson || Object.keys(srcJson).length === 0) {
        throw new ApiError(409, "source_not_ready", "源简历不存在或还没有生成完成");
      }
      await aiQueue.add(
        "resume_derive",
        { resumeId: id, sourceResumeId: src.id, targetType: resume.resumeType },
        { jobId },
      );
    } else {
      await aiQueue.add("resume_generate", { resumeId: id }, { jobId });
    }
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(503, "queue_unavailable", "后台服务暂不可用，请稍后再试");
  }
  return ok({ resumeId: id, queued: true }, 202);
});
