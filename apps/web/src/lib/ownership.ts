// 关联 ID 归属校验：写入 skillIds / projectIds / experienceId / resumeId 等外键前，
// 确认这些记录都属于当前用户，防止把别人的记录关联进来、再通过 include 读出名称（IDOR）。

import { prisma } from "@careeros/db";
import { ApiError } from "@/lib/api";

type Kind = "skill" | "project" | "experience" | "resume";

async function countOwned(kind: Kind, userId: string, ids: string[]): Promise<number> {
  const where = { id: { in: ids }, userId };
  switch (kind) {
    case "skill":
      return prisma.skill.count({ where });
    case "project":
      return prisma.project.count({ where: { ...where, deletedAt: null } });
    case "experience":
      return prisma.careerExperience.count({ where: { ...where, deletedAt: null } });
    case "resume":
      return prisma.resume.count({ where: { ...where, deletedAt: null } });
  }
}

/** 所有 id 都属于该用户才通过；空值 / 空数组直接通过。不通过抛 400。 */
export async function assertOwned(kind: Kind, userId: string, ids: (string | null | undefined)[] | string | null | undefined) {
  const list = [...new Set((Array.isArray(ids) ? ids : [ids]).filter((x): x is string => !!x))];
  if (list.length === 0) return;
  const n = await countOwned(kind, userId, list);
  if (n !== list.length) {
    throw new ApiError(400, "invalid_reference", "关联的记录不存在或不属于你");
  }
}
