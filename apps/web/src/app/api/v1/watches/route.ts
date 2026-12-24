import { prisma } from "@careeros/db";
import { jobWatchInput } from "@careeros/shared";
import { handler, ok, parseBody, requireUser, ApiError } from "@/lib/api";
import { SUBMIT_WATCH_NAME } from "@/lib/user-jobs";

// 每人监测任务数、每个任务来源数上限：worker 单线程串行跑，不设上限会拖住所有人的抓取
const MAX_WATCHES = 20;
const MAX_SOURCES = 30;

export const GET = handler(async () => {
  const { userId } = await requireUser();
  const data = await prisma.jobWatch.findMany({
    // 系统自建的“我的收录”不显示：它只是手动收录岗位的挂载点，误点运行 / 删除会丢数据
    where: { userId, NOT: { name: SUBMIT_WATCH_NAME, sources: { isEmpty: true } } },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { jobs: { where: { status: "new" } } } } },
  });
  return ok({
    data: data.map(({ _count, ...w }) => ({ ...w, newJobCount: _count.jobs })),
  });
});

export const POST = handler(async (req) => {
  const { userId } = await requireUser();
  const input = await parseBody(req, jobWatchInput);
  if (input.sources.length > MAX_SOURCES) {
    throw new ApiError(400, "too_many_sources", `一个监测任务最多选 ${MAX_SOURCES} 个来源`);
  }
  const count = await prisma.jobWatch.count({ where: { userId, NOT: { name: SUBMIT_WATCH_NAME } } });
  if (count >= MAX_WATCHES) {
    throw new ApiError(400, "too_many_watches", `最多创建 ${MAX_WATCHES} 个监测任务，请先删除不用的`);
  }
  const created = await prisma.jobWatch.create({
    data: {
      userId,
      name: input.name,
      keywords: input.keywords,
      sources: input.sources,
      locations: input.locations,
      matchCategories: input.matchCategories,
      matchRoles: input.matchRoles,
      matchRegions: input.matchRegions,
      matchLanguages: input.matchLanguages,
      matchExperience: input.matchExperience,
      excludeKeywords: input.excludeKeywords,
      maxAgeDays: input.maxAgeDays ?? null,
      intervalMinutes: input.intervalMinutes,
      enabled: input.enabled,
    },
  });
  return ok(created, 201);
});
