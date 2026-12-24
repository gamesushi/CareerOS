import { prisma } from "@careeros/db";
import { handler, ok, requireUser, ApiError } from "@/lib/api";
import { fileToMarkdown, ConvertError, MAX_IMPORT_BYTES } from "@/lib/md/convert";
import { toMdName } from "@/lib/md/paths";

export const runtime = "nodejs";

const MAX_FILES = 10;

/** POST multipart：files[] → 解析为 .md 存入 02_历史报告与成果（同名自动加序号） */
export const POST = handler(async (req) => {
  const { userId } = await requireUser();
  const form = await req.formData().catch(() => {
    throw new ApiError(400, "invalid_form", "请求必须是 multipart/form-data");
  });
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (files.length === 0) throw new ApiError(400, "missing_file", "没有收到文件");
  if (files.length > MAX_FILES) throw new ApiError(400, "too_many", `一次最多 ${MAX_FILES} 个文件`);

  const results: { fileName: string; path?: string; error?: string }[] = [];
  for (const f of files) {
    if (f.size === 0 || f.size > MAX_IMPORT_BYTES) {
      results.push({ fileName: f.name, error: f.size === 0 ? "文件为空" : "文件不能超过 15MB" });
      continue;
    }
    try {
      const md = await fileToMarkdown(f.name, Buffer.from(await f.arrayBuffer()));
      const base = toMdName(f.name).replace(/\.md$/, "");
      let path = `02_历史报告与成果/${base}.md`;
      for (let i = 2; await prisma.mdDocument.findUnique({ where: { userId_path: { userId, path } }, select: { id: true } }); i++) {
        path = `02_历史报告与成果/${base}(${i}).md`;
      }
      await prisma.mdDocument.create({ data: { userId, path, content: md } });
      results.push({ fileName: f.name, path });
    } catch (e) {
      results.push({ fileName: f.name, error: e instanceof ConvertError ? e.message : "解析失败" });
    }
  }
  return ok({ data: results });
});
