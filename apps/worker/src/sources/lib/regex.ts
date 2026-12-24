// 关键词正则构建器：给纯 ASCII 词条自动加「单词边界」，避免子串误命中
// （如 unity→community、rag→storage、sft→microsoft、ui→build、ios→scenarios）。
// - 含 CJK 的词条保持子串匹配（中日文没有空格分词）。
// - ASCII 词条允许尾部复数 s；词条以 * 结尾表示词干（如 brand* 匹配 branding）。
// - 已自带 \b 的词条原样保留。

/** 按顶层 `|` 切分（括号内的 | 不切）。 */
export function splitTopLevel(src: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  let inClass = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (ch === "\\") {
      cur += ch + (src[++i] ?? "");
      continue;
    }
    if (inClass) {
      if (ch === "]") inClass = false;
      cur += ch;
      continue;
    }
    if (ch === "[") inClass = true;
    else if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "|" && depth === 0) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

const NON_ASCII = /[^\x00-\x7f]/;

function boundTerm(term: string): string {
  if (NON_ASCII.test(term)) return term;
  if (term.startsWith("\\b") || term.startsWith("(?<")) return term;
  const stem = term.endsWith("*");
  const body = stem ? term.slice(0, -1) : term;
  const tail = stem ? "[a-z]*" : body.endsWith("\\b") ? "" : "s?";
  return `(?<![a-z0-9])${body}${tail}${body.endsWith("\\b") ? "" : "(?![a-z0-9])"}`;
}

/** 把 `/a|b|c/i` 的词条表加上单词边界，返回新的不区分大小写正则。 */
export function B(re: RegExp): RegExp {
  return new RegExp(splitTopLevel(re.source).map(boundTerm).join("|"), "i");
}
