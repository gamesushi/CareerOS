import { handler, ok, requireUser } from "@/lib/api";
import { importDiscoveredJobAsJd } from "@/lib/resume-generation";

// 发现的岗位 → 一键导入为 JD：进入既有 解析→匹配 管线。
// 列表接口只给职责摘要（snippet），全文以原链接为准；解析基于现有信息，
// 匹配报告页保留原链接供投递。
export const POST = handler(async (_req, { params }) => {
  const { userId } = await requireUser();
  const { id } = await params;
  const { jdId, created } = await importDiscoveredJobAsJd(userId, id);
  return created ? ok({ jdId }, 202) : ok({ jdId, already: true });
});
