// 按新分类器重算已入库岗位的 categories / roles / regions / languages / experience。
// 默认只统计（dry-run）；加 --apply 才写库。
//   pnpm --filter worker exec tsx --env-file=.env scripts/reclassify-jobs.ts [--apply]
import { prisma } from "@careeros/db";
import { deriveCategories } from "../src/sources/lib/category";
import { deriveJobTags } from "../src/sources/lib/taxonomy";
import { SOURCES } from "../src/sources";

const apply = process.argv.includes("--apply");
const same = (a: unknown, b: unknown[]) => JSON.stringify(a) === JSON.stringify(b);

async function main() {
  let scanned = 0;
  let changed = 0;
  let cursor: string | undefined;
  for (;;) {
    const rows = await prisma.discoveredJob.findMany({
      take: 500,
      orderBy: { id: "asc" },
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    if (!rows.length) break;
    cursor = rows[rows.length - 1]!.id;
    for (const r of rows) {
      scanned++;
      const aff = SOURCES[r.source]?.category;
      const text = `${r.title} ${r.snippet ?? ""}`;
      const categories = deriveCategories(text, aff);
      const tags = deriveJobTags({ title: r.title, company: r.company ?? "", location: r.location ?? "", snippet: r.snippet ?? "" });
      if (
        same(r.categories, categories) && same(r.roles, tags.roles) && same(r.regions, tags.regions) &&
        same(r.languages, tags.languages) && same(r.experience, tags.experience)
      ) continue;
      changed++;
      if (apply) {
        await prisma.discoveredJob.update({
          where: { id: r.id },
          data: { categories, roles: tags.roles, regions: tags.regions, languages: tags.languages, experience: tags.experience },
        });
      }
    }
  }
  console.log(`${apply ? "更新" : "将更新"} ${changed} / ${scanned} 条`);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
