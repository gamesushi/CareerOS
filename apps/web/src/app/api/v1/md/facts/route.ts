import { z } from "zod";
import { prisma } from "@careeros/db";
import { handler, ok, parseBody, requireUser, ApiError } from "@/lib/api";
import { chat } from "@/lib/ai";
import { startAiRun, finishAiRun, aiRateLimited } from "@/lib/ai-log";
import { FACTS_PATH, FACTS_TEMPLATE, MAX_FACTS_CHARS } from "@/lib/md/paths";

export const runtime = "nodejs";

const bodySchema = z.object({
  question: z.string().max(12_000), // AI 上一条提问
  answer: z.string().min(1).max(4_000), // 用户的回答
});

const SYSTEM = `你从求职者的回答里抽取"事实"，存入他的事实库。
规则：
- 只抽取用户在回答里明确说出的内容，一条一个事实，一句话，保留数字、名称、范围，用第一人称省略主语（如"持有日语 N1"）。
- 用户没说的、你推断的、AI 提问里的假设，一律不要写。
- 用户回答"没有""没做过""不确定"时，不抽取；纯闲聊、指令（如"帮我改一下"）也不抽取。
- 只输出 JSON：{"facts":["..."]}，没有就输出 {"facts":[]}。最多 8 条。`;

/** POST：从一轮「AI 提问 → 用户回答」里抽取已确认事实，追加到 05_事实库.md（去重）。 */
export const POST = handler(async (req) => {
  const { userId } = await requireUser();
  const input = await parseBody(req, bodySchema);

  if (await aiRateLimited(userId, "writing", 40, 60)) {
    throw new ApiError(429, "rate_limited", "请求过于频繁");
  }
  const runId = await startAiRun(userId, "writing");
  const t0 = Date.now();
  let facts: string[] = [];
  try {
    const res = await chat({
      system: SYSTEM,
      user: `【AI 的提问】\n${input.question.slice(-6000)}\n\n【用户的回答】\n${input.answer}`,
      json: true,
      temperature: 0,
      model: "deepseek-v4-flash",
    });
    await finishAiRun(runId, { status: "succeeded", model: res.model, tokensIn: res.tokensIn, tokensOut: res.tokensOut, latencyMs: Date.now() - t0 });
    try {
      const parsed = JSON.parse(res.content) as { facts?: unknown };
      if (Array.isArray(parsed.facts)) {
        facts = parsed.facts
          .filter((f): f is string => typeof f === "string")
          .map((f) => f.replace(/\s+/g, " ").trim())
          .filter((f) => f.length >= 2 && f.length <= 200)
          .slice(0, 8);
      }
    } catch {
      /* 模型没按 JSON 返回：当作没有事实 */
    }
  } catch (e) {
    await finishAiRun(runId, { status: "failed", latencyMs: Date.now() - t0, error: String(e) });
    throw new ApiError(502, "ai_error", "事实提取失败");
  }

  if (facts.length === 0) return ok({ data: { added: [] as string[] } });

  const doc = await prisma.mdDocument.findUnique({ where: { userId_path: { userId, path: FACTS_PATH } } });
  const current = doc?.content ?? FACTS_TEMPLATE;
  const existing = new Set(current.split("\n").map((l) => l.replace(/^- /, "").trim()));
  const added = facts.filter((f) => !existing.has(f));
  if (added.length === 0) return ok({ data: { added: [] as string[] } });

  const next = `${current.replace(/\n*$/, "\n")}${added.map((f) => `- ${f}`).join("\n")}\n`;
  if (next.length > MAX_FACTS_CHARS) throw new ApiError(400, "facts_full", "事实库已满，请先整理 05_事实库.md");
  await prisma.mdDocument.upsert({
    where: { userId_path: { userId, path: FACTS_PATH } },
    update: { content: next },
    create: { userId, path: FACTS_PATH, content: next },
  });
  return ok({ data: { added } });
});
