import { prisma } from "@careeros/db";
import { handler, ok, requireUser, ApiError } from "@/lib/api";
import { watchQueue } from "@/lib/queue";
import { SUBMIT_WATCH_NAME } from "@/lib/user-jobs";

export const POST = handler(async (_req, { params }) => {
  const { userId } = await requireUser();
  const { id } = await params;
  const watch = await prisma.jobWatch.findFirst({ where: { id, userId } });
  if (!watch) throw new ApiError(404, "not_found", "监测任务不存在");
  if (watch.sources.length === 0) {
    throw new ApiError(400, "no_sources", watch.name === SUBMIT_WATCH_NAME ? "“我的收录”不需要运行" : "这个监测任务没有选择来源");
  }
  // 同一个任务排队/运行中时不重复入队（连点会堆满单线程的抓取队列）；完成后移除，下次可再触发
  await watchQueue.add(
    "watch_poll",
    { watchId: id },
    { jobId: `watch-run-${id}`, removeOnComplete: true, removeOnFail: true },
  );
  return ok({ queued: true }, 202);
});
