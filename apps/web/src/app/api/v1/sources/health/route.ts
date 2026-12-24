import { handler, ok, requireUser } from "@/lib/api";
import { listBrokenSourceIds } from "@/lib/admin/sources";

// 暂时不可用的来源 id 列表（连续体检 / 抓取失败）。监测页选来源时据此标灰。
export const GET = handler(async () => {
  await requireUser();
  return ok({ broken: await listBrokenSourceIds() });
});
