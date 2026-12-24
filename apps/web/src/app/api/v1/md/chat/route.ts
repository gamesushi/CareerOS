import { z } from "zod";
import { handler, ok, parseBody, requireUser, ApiError } from "@/lib/api";
import { chat } from "@/lib/ai";
import { prisma } from "@careeros/db";
import { FACTS_PATH } from "@/lib/md/paths";
import { startAiRun, finishAiRun, aiRateLimited } from "@/lib/ai-log";

export const runtime = "nodejs";

const bodySchema = z.object({
  mode: z.enum(["quick", "coach"]),
  doc: z.string().max(60_000), // 当前打开的 MD 全文
  selection: z.string().max(10_000).optional(), // 选中的段落（精修讨论的焦点）
  jd: z.string().max(8_000).optional(), // 目标岗位 JD
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(12_000) }))
    .min(1)
    .max(30),
});

const REVISE_RULE = `
当你给出可直接替换的修改稿时，把修改稿完整放在下面这对标记之间（标记各占一行，标记外写说明）：
<<<REVISED>>>
（修改后的 Markdown）
<<<END>>>
修改稿只包含被修改的那部分（有"选中段落"时只写该段的新版本，否则写整份文档的新版本）。`;

const QUICK = `你是简历编辑助手。根据用户的一次性指令（润色、精简、翻译、套用结构等）直接改写。
规则：
- 只基于文档里已有的事实，不编造经历、公司、数字、头衔。
- 保持 Markdown 结构（标题层级、列表）。
- 不新增"岗位匹配要点"这类对照 JD 的章节，也不照抄 JD 用语；只调整原有内容的措辞和顺序。
- JD 要求而简历里没有的信息不要写进修改稿，在说明里列出缺口，请候选人补充。
- 先给出修改稿，说明不超过两句话。${REVISE_RULE}`;

const COACH = `你是一位资深 HR / 猎头 / 行业导师，正在和候选人 1 对 1 打磨简历。像真人聊天，直接、具体。

流程：
A. 有目标 JD 且还没做过缺口诊断时，先做诊断：把 JD 里的硬性要求和加分项逐条对照当前文档，输出两部分——「文档里已有证据」（引用原文，并说明可以怎样写得更短更有力）和「文档里没有证据」。对后者把问题合并成一个编号清单，一次问完，每题一句话，问法要具体（有没有、怎么做的、多大规模、哪个项目）。此时不要给修改稿。
B. 候选人回答后，把回答当作事实写进修改稿，措辞保持候选人的原意和规模，不夸大。你自己推断出来、候选人没明说的细节，不要写进稿子，改在说明里用「待确认：…」列出。
C. 没有 JD 时，先诊断这段最弱的一两点（缺量化、缺角色边界），一次只问 1-2 个关键问题。候选人没回答前不要硬写；明确让你直接写时再写。

写稿规则：
- 只使用文档和对话里出现的事实，绝不编造经历、公司、数字、证书；不确定的数字用"__"留空。
- 用短句、普通词，不堆形容词和套话；经历按时间倒序。
- 不新增"岗位匹配要点"这类对照 JD 的章节，不照抄 JD 用语，只把候选人真实做过的事写清楚。
- 文档里有互相矛盾的说法（如年限、职级）时，在说明里指出，请候选人选一个。${REVISE_RULE}`;

export const POST = handler(async (req) => {
  const { userId } = await requireUser();
  const input = await parseBody(req, bodySchema);
  const last = input.messages[input.messages.length - 1];
  if (last.role !== "user") throw new ApiError(400, "invalid_messages", "最后一条必须是用户消息");

  const factsDoc = await prisma.mdDocument.findUnique({
    where: { userId_path: { userId, path: FACTS_PATH } },
    select: { content: true },
  });
  const facts = (factsDoc?.content ?? "").split("\n").filter((l) => l.startsWith("- ")).join("\n").slice(0, 8000);

  const ctx = [
    `【当前文档】\n${input.doc.trim() || "（空）"}`,
    input.selection?.trim() ? `【选中的段落（本次讨论焦点）】\n${input.selection.trim()}` : "",
    facts ? `【已确认事实库（候选人之前亲口确认过，可直接使用；不要再问这些）】\n${facts}` : "",
    input.jd?.trim() ? `【目标岗位 JD】\n${input.jd.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  // 文档上下文放在 system 里，对话历史原样保留，避免每轮重复拼进用户消息
  const system = `${input.mode === "coach" ? COACH : QUICK}\n\n${ctx}`;
  const history = input.messages.slice(0, -1);

  if (await aiRateLimited(userId, "writing", 30, 60)) {
    throw new ApiError(429, "rate_limited", "发送过于频繁，请稍后再试");
  }
  const runId = await startAiRun(userId, "writing");
  const t0 = Date.now();
  try {
    const res = await chat({ system, history, user: last.content, temperature: 0.6, model: "deepseek-v4-flash" });
    await finishAiRun(runId, { status: "succeeded", model: res.model, tokensIn: res.tokensIn, tokensOut: res.tokensOut, latencyMs: Date.now() - t0 });
    return ok({ data: { content: res.content } });
  } catch (e) {
    await finishAiRun(runId, { status: "failed", latencyMs: Date.now() - t0, error: String(e) });
    throw new ApiError(502, "ai_error", `AI 调用失败：${e instanceof Error ? e.message : String(e)}`);
  }
});
