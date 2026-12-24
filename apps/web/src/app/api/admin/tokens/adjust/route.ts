// 管理员调节某用户 token 余额：grant（发放/模拟充值）或 deduct（扣减校正）。
// 仅管理员可调用（requireAdmin 门禁）；操作后返回变动后的余额，并写管理审计。

import { z } from "zod";
import { prisma } from "@careeros/db";
import { handler, ok, parseBody, requireAdmin, ApiError } from "@/lib/api";
import { getBalance, grantTokens } from "@/lib/tokens";
import { logAdminAction } from "@/lib/admin/audit";
import { clientIp } from "@/lib/rate-limit";

const adjustInput = z.object({
  userId: z.string().uuid(),
  action: z.enum(["grant", "deduct"]),
  amount: z.number().int().positive().max(10_000_000),
  note: z.string().max(200).optional(),
});

export const POST = handler(async (req) => {
  const { userId: actorId } = await requireAdmin();
  const { userId, action, amount, note } = await parseBody(req, adjustInput);

  const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!target) throw new ApiError(404, "not_found", "用户不存在");

  const before = await getBalance(userId);
  // 扣减不能超过当前余额（旧实现可以扣成负数）
  if (action === "deduct" && amount > before) {
    throw new ApiError(400, "insufficient_balance", `扣减数量超过当前余额（${before}）`);
  }
  const balance = await grantTokens(userId, amount, action, note);

  // 资金类操作必须留痕（旧实现是 admin 写接口里唯一没有审计的）
  await logAdminAction({
    actorId,
    action: "other",
    targetType: "token_balance",
    targetId: userId,
    before: { balance: before },
    after: { balance, action, amount },
    reason: note ?? null,
    ip: clientIp(req),
  });

  return ok({ userId, action, balance });
});
