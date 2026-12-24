import { handler, ok, parseBody, requireUser, ApiError } from "@/lib/api";
import { chat } from "@/lib/ai";
import { startAiRun, finishAiRun, aiRateLimited } from "@/lib/ai-log";
import { z } from "zod";

const translateInput = z.object({
  name: z.string().optional(),
  headline: z.string().optional(),
  summary: z.string().optional(),
  preferredCity: z.string().optional(),
  address: z.string().optional(),
});

export const POST = handler(async (req) => {
  const { userId } = await requireUser();
  const input = await parseBody(req, translateInput);

  const system = `你是一个专业的求职简历多语言翻译专家。请将用户提供的个人基本信息（姓名、职业头衔/Headline、个人简介/Summary、意向工作城市、联系地址）翻译地道并符合当地职场习惯，分别翻译为英文 (en) 和日文 (ja)。
格式要求：必须返回 JSON 对象，结构如下：
{
  "en": {
    "name": "英文姓名 (如拼音/英文名)",
    "headline": "地道的英文职业头衔",
    "summary": "地道的英文职业简介",
    "preferredCity": "英文城市名 (如 Tokyo)",
    "address": "英文地址"
  },
  "ja": {
    "name": "日文姓名 (如日文汉字或片假名)",
    "headline": "日文職種・肩書",
    "summary": "日文職務要約・自己PR",
    "preferredCity": "日文城市名 (如 東京)",
    "address": "日文地址"
  }
}`;

  if (await aiRateLimited(userId, "translate", 8, 60)) {
    throw new ApiError(429, "rate_limited", "翻译请求过于频繁，请稍后再试");
  }
  const runId = await startAiRun(userId, "translate");
  let res: Awaited<ReturnType<typeof chat>>;
  try {
    res = await chat({
      system,
      user: JSON.stringify(input),
      json: true,
      temperature: 0.2,
    });
  } catch (e) {
    // 旧实现这里没有收尾，aiRun 永远停在 running
    await finishAiRun(runId, { status: "failed", error: e instanceof Error ? e.message : "translate failed" });
    throw new ApiError(502, "ai_failed", "翻译服务暂时不可用，请稍后再试");
  }
  await finishAiRun(runId, { status: "succeeded", model: res.model, tokensIn: res.tokensIn, tokensOut: res.tokensOut });

  // 模型返回的不是合法结构时如实报错。旧实现会把原文复制到 en/ja 当作“译文”返回，用户以为翻译成功了
  let data: unknown;
  try {
    data = JSON.parse(res.content);
  } catch {
    data = null;
  }
  const d = data as { en?: unknown; ja?: unknown } | null;
  if (!d || typeof d.en !== "object" || typeof d.ja !== "object") {
    throw new ApiError(502, "ai_bad_output", "翻译结果格式不正确，请重试");
  }
  return ok(d);
});
