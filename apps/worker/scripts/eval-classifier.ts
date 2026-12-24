// 用真实语料评估分类器：pnpm --filter worker exec tsx scripts/eval-classifier.ts <corpus.json>
import { readFileSync } from "node:fs";
import { classifyCategories } from "../src/sources/lib/category";
import { deriveJobTags } from "../src/sources/lib/taxonomy";

type J = { src: string; title: string; company: string; location: string; snippet: string };
const jobs: J[] = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
const cnt = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
const cats = new Map<string, number>();
const roles = new Map<string, number>();
const exp = new Map<string, number>();
let noRole = 0;
for (const j of jobs) {
  const text = [j.title, j.company, j.location, j.snippet].join(" ");
  classifyCategories(text).forEach((c) => cnt(cats, c));
  const t = deriveJobTags(j);
  if (!t.roles.length) noRole++;
  t.roles.forEach((x) => cnt(roles, x));
  t.experience.forEach((x) => cnt(exp, x));
}
const show = (n: string, m: Map<string, number>) =>
  console.log(n, JSON.stringify(Object.fromEntries([...m].sort((a, b) => b[1] - a[1]))));
console.log("total", jobs.length, "noRole", noRole);
show("cats", cats); show("roles", roles); show("exp", exp);
// 抽样：标题含 engineer 但被判 tech 的非软件岗位；标题含 manager 被判 lead
const bad = jobs.filter((j) => /(mechanical|sales|field|manufactur|process|electrical|civil|solutions?) engineer|商务/i.test(j.title) && classifyCategories(j.title + " " + j.snippet).includes("tech"));
console.log("nonSoftwareEngineer→tech", bad.length, bad.slice(0, 5).map((j) => j.title));
const pm = jobs.filter((j) => /(product|project|program|community|account) manager|产品经理|项目经理/i.test(j.title) && deriveJobTags(j).experience.includes("lead"));
console.log("PM→lead", pm.length);
