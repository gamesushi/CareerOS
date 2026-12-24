// 岗位品类分类器（可复用、可扩展）。
// 通过关键词规则把一段文本（岗位标题+公司+地点+摘要）映射到品类标签。
// 未来新增品类（如 finance 金融 / medical 医疗 / …）只需：
//   1) 在 RULES 增加一条正则；
//   2) 把品类 id 加进 JOB_CATEGORY_IDS；
//   3) 在 i18n 增加 category.<id> 文案。
// 其它代码（适配器、匹配、UI）无需改动。

import { B } from "./regex";

export type JobCategory = "game" | "finance" | "tech" | "ai" | "general";

/** 需要匹配的「具体品类」（不含 general 兜底）。 */
export const JOB_CATEGORY_IDS: Exclude<JobCategory, "general">[] = ["game", "finance", "tech", "ai"];

// 所有 ASCII 词条经 B() 自动加单词边界；CJK 词条为子串匹配。
const RULES: Record<Exclude<JobCategory, "general">, RegExp> = {
  // 游戏类：厂商名、产品名、引擎、岗位类型
  game: B(
    /游戏|手游|网游|原神|崩坏|星穹铁道|绝区零|米哈游|关卡|数值策划|unity(3d)?|unreal|虚幻|cocos|game|gaming|gameplay|gamification|level\s?design|concept\s?art(ist)?|world\s?build(ing|er)|esports?|ゲーム|ガチャ|ソシャゲ/i,
  ),
  // 金融类
  finance: B(
    /金融|量化|投行|证券|基金|风控|银行|保险|理财|financ*|fintech|trading|trader|invest*|quant|bank*|asset\s?management|wealth|hedge\s?fund|credit|lending|payments?|fraud|アセット|証券|銀行|金融/i,
  ),
  // 技术类（软件研发）。仅写 "engineer" 不算技术（机械/销售/现场工程师不是软件）
  tech: B(
    /后端|前端|全栈|算法|软件|研发|开发工程师|软件开发|编程|程序员|(?<!商务|业务|市场|渠道|客户|拓展|产品|活动)开发(?!商)|机器学习|测试开发|运维|エンジニア|プログラマ|(?<!商務)開発|software|sde|swe|developer|programmer|devops|sre|site\s?reliability|full.?stack|back.?end|front.?end|data\s?(scientist|engineer)|machine\s?learning|(software|backend|frontend|web|mobile|ios|android|data|ml|ai|cloud|platform|infrastructure|security|network|systems?|application|api|firmware|embedded|test|qa|sdet|devops|reliability|build|release|graphics|gameplay|engine|research)\s?(engineer|developer|scientist)/i,
  ),
  // AI 类：大模型 / 生成式 AI / LLM / Agent / 具身智能 / CV / NLP / 多模态 / 深度学习 / 强化学习
  ai: B(
    /artificial\s?intelligence|ai|aigc|llms?|large\s?language\s?model|small\s?language\s?model|genai|generative\s?ai|gpt|chatgpt|deepseek|qwen|llama|rag|prompt\s?engineer*|prompt\s?工程|agentic|ai\s?agent|llm\s?agent|multi.?agent|智能体|数字员工|智能助手|大模型|基座模型|基模|预训练|sft|rlhf|lora|大语言模型|生成式|文生图|图生文|text\s?to\s?image|image\s?to\s?text|diffusion\s?model|stable\s?diffusion|自然语言处理|nlp|计算机视觉|computer\s?vision|cv|视觉大模型|视觉语言模型|vlm|ocr|图像识别|视频理解|语音识别|speech\s?recognition|asr|tts|语音合成|多模态|multimodal|深度学习|deep\s?learning|强化学习|reinforcement\s?learning|具身智能|embodied\s?(ai|intelligence)|vla|machine\s?learning|ml|推荐算法|搜索算法|广告算法|排序算法|图神经网络|gnn|联邦学习|迁移学习|人工知能|機械学習|生成ai|大規模言語モデル/i,
  ),
};

const HEAD_LEN = 100;
const HEAD_ONLY = new Set<string>(["ai", "finance"]);

/** 文本 → 品类标签数组（无命中返回 ["general"]）。 */
export function classifyCategories(text: string): JobCategory[] {
  const lower = text.toLowerCase();
  // AI / 金融 是「岗位性质」，只看开头（标题段）；正文常顺带提到 AI、credit 等，全文匹配会误标。
  const head = lower.slice(0, HEAD_LEN);
  const hits = JOB_CATEGORY_IDS.filter((c) => RULES[c].test(HEAD_ONLY.has(c) ? head : lower));
  return hits.length ? hits : ["general"];
}

/** 合并「来源品类亲和（如游戏厂默认游戏类）」与「文本分类」，去重。 */
export function deriveCategories(text: string, sourceCategory?: JobCategory): JobCategory[] {
  const set = new Set<JobCategory>(classifyCategories(text));
  if (sourceCategory) set.add(sourceCategory);
  return [...set];
}

/** 非 i18n 场景的英文回退标签（适配器日志/调试用）。 */
export const CATEGORY_LABEL_FALLBACK: Record<JobCategory, string> = {
  game: "Game",
  finance: "Finance",
  tech: "Tech",
  ai: "AI",
  general: "General",
};
