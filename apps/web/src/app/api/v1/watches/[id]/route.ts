import { prisma } from "@careeros/db";
import { jobWatchInput } from "@careeros/shared";
import { handler, ok, parseBody, requireUser, ApiError } from "@/lib/api";
import { SUBMIT_WATCH_NAME } from "@/lib/user-jobs";

async function findOwned(userId: string, id: string) {
  const row = await prisma.jobWatch.findFirst({ where: { id, userId } });
  if (!row) throw new ApiError(404, "not_found", "监测任务不存在");
  if (row.name === SUBMIT_WATCH_NAME && row.sources.length === 0) {
    throw new ApiError(403, "system_watch", "“我的收录”是系统任务，不能修改或删除");
  }
  return row;
}

export const PUT = handler(async (req, { params }) => {
  const { userId } = await requireUser();
  const { id } = await params;
  await findOwned(userId, id);
  const input = await parseBody(req, jobWatchInput.partial());
  if (input.sources && input.sources.length > 30) {
    throw new ApiError(400, "too_many_sources", "一个监测任务最多选 30 个来源");
  }
  const updated = await prisma.jobWatch.update({ where: { id }, data: input });
  return ok(updated);
});

export const DELETE = handler(async (_req, { params }) => {
  const { userId } = await requireUser();
  const { id } = await params;
  await findOwned(userId, id);
  await prisma.jobWatch.delete({ where: { id } });
  return ok({ deleted: true });
});
