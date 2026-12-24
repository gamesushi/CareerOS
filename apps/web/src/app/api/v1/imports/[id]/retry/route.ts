import { prisma } from "@careeros/db";
import { handler, ok, requireUser, ApiError } from "@/lib/api";
import { aiQueue } from "@/lib/queue";

const STUCK_MS = 10 * 60 * 1000;

/** 重试失败的导入：重置状态并重新入队解析任务（源文件仍在 S3，无需重传）。 */
export const POST = handler(async (_req, { params }) => {
  const { userId } = await requireUser();
  const { id } = await params;
  const imp = await prisma.resumeImport.findFirst({
    where: { id, userId },
    select: { id: true, status: true, updatedAt: true },
  });
  if (!imp) throw new ApiError(404, "not_found", "导入记录不存在");
  // 失败的可以重试；卡在进行中超过 10 分钟没动静的也可以（worker 重启、任务丢失时 DB 状态不会变成 failed）
  const stuck =
    ["pending", "parsing", "extracting"].includes(imp.status) &&
    Date.now() - imp.updatedAt.getTime() > STUCK_MS;
  if (imp.status !== "failed" && !stuck) {
    throw new ApiError(409, "not_retryable", "仅失败或长时间无进展的导入可以重试");
  }

  await prisma.resumeImport.update({
    where: { id },
    data: { status: "pending", error: null },
  });
  // jobId 加时间戳避免与 BullMQ 中已完成/失败的同名 job 冲突
  await aiQueue.add("resume_parse", { importId: id }, { jobId: `resume-parse-${id}-${Date.now()}` });
  return ok({ retried: true, status: "pending" }, 202);
});
