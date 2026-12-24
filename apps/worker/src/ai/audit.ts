import { prisma, AiRunKind, Prisma } from "@careeros/db";
import { assertAiQuota, deductTokens, costForModel } from "../billing/tokens";

// 每次 LLM 调用落 ai_runs（docs/design/04 §0：审计与成本追踪）

export async function startRun(params: {
  userId: string;
  kind: AiRunKind;
  inputRef: Record<string, unknown>;
  promptVersion: string;
  /** 不调用 LLM 的任务（如本地打分的 JD 匹配）不受额度限制 */
  skipQuota?: boolean;
}) {
  // 预检 token 额度（余额 + 每日上限），不足抛 TokenQuotaError（402 语义）。
  // 不足时也写一条 failed 记录再抛：简历/匹配页面靠最近一条 run 判断状态，
  // 没有记录就会一直显示“生成中”，用户永远等不到结果。
  if (!params.skipQuota) {
    try {
      await assertAiQuota(params.userId, params.kind);
    } catch (e) {
      await prisma.aiRun.create({
        data: {
          userId: params.userId,
          kind: params.kind,
          status: "failed",
          error: "quota_exceeded: AI 额度不足或已达今日上限",
          inputRef: params.inputRef as Prisma.InputJsonValue,
          promptVersion: params.promptVersion,
          finishedAt: new Date(),
        },
      });
      throw e;
    }
  }
  return prisma.aiRun.create({
    data: {
      userId: params.userId,
      kind: params.kind,
      status: "running",
      inputRef: params.inputRef as Prisma.InputJsonValue,
      promptVersion: params.promptVersion,
    },
  });
}

export async function finishRun(
  runId: string,
  outcome:
    | { ok: true; model: string; tokensIn: number; tokensOut: number; latencyMs: number }
    | { ok: false; error: string; latencyMs: number },
) {
  const run = await prisma.aiRun.findUnique({ where: { id: runId }, select: { userId: true } });
  const data: Prisma.AiRunUpdateInput = outcome.ok
    ? {
        status: "succeeded",
        model: outcome.model,
        tokensIn: outcome.tokensIn,
        tokensOut: outcome.tokensOut,
        latencyMs: outcome.latencyMs,
        finishedAt: new Date(),
      }
    : { status: "failed", error: outcome.error, latencyMs: outcome.latencyMs, finishedAt: new Date() };

  // 成功调用按 tokensIn+tokensOut 扣费，并写真实 ¥ 成本（costUsd）/ 内部 token（costTokens）
  if (outcome.ok && run?.userId) {
    const amount = outcome.tokensIn + outcome.tokensOut;
    if (amount > 0) {
      data.costTokens = amount;
      data.costUsd = new Prisma.Decimal(await costForModel(outcome.model, outcome.tokensIn, outcome.tokensOut));
      await deductTokens(run.userId, amount, "ai_run", runId).catch((e) => console.warn("[billing] deduct failed", e));
    }
  }

  await prisma.aiRun.update({ where: { id: runId }, data });
}
