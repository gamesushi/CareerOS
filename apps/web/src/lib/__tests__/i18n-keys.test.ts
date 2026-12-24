import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

// 代码里用到的 t("x.y") 字面量键，必须在 en 和 zh-CN 里都有，否则页面会显示原始 key。
const SRC = path.resolve(__dirname, "../..");

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === "messages" || e.name === "node_modules" || e.name === "__tests__") continue;
      walk(p, out);
    } else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

describe("i18n 键完整性", () => {
  const en = JSON.parse(fs.readFileSync(path.join(SRC, "messages/en.json"), "utf8")) as Record<string, string>;
  const zh = JSON.parse(fs.readFileSync(path.join(SRC, "messages/zh-CN.json"), "utf8")) as Record<string, string>;
  const used = new Map<string, string>();
  for (const f of walk(SRC)) {
    for (const m of fs.readFileSync(f, "utf8").matchAll(/\bt\(\s*"([a-zA-Z][\w.]*\.[\w.]+)"/g)) {
      if (!used.has(m[1])) used.set(m[1], path.relative(SRC, f));
    }
  }

  it("en.json 不缺键", () => {
    const missing = [...used].filter(([k]) => !(k in en)).map(([k, f]) => `${k} (${f})`);
    expect(missing).toEqual([]);
  });
  it("zh-CN.json 不缺键", () => {
    const missing = [...used].filter(([k]) => !(k in zh)).map(([k, f]) => `${k} (${f})`);
    expect(missing).toEqual([]);
  });
});
