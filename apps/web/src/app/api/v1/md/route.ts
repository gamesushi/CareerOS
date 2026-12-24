import { z } from "zod";
import { prisma } from "@careeros/db";
import { handler, ok, parseBody, requireUser, ApiError } from "@/lib/api";
import { normalizePath, MAX_DOC_CHARS, MASTER_PATH, MASTER_TEMPLATE, FACTS_PATH, FACTS_TEMPLATE } from "@/lib/md/paths";

export const runtime = "nodejs";

const MAX_DOCS = 500;

function pathParam(req: Request): string {
  const raw = new URL(req.url).searchParams.get("path") ?? "";
  const p = normalizePath(raw);
  if (!p) throw new ApiError(400, "invalid_path", "路径不合法");
  return p;
}

/** GET /api/v1/md → 文件列表；GET /api/v1/md?path=x → 单个文件内容 */
export const GET = handler(async (req) => {
  const { userId } = await requireUser();
  if (new URL(req.url).searchParams.has("path")) {
    const path = pathParam(req);
    let doc = await prisma.mdDocument.findUnique({ where: { userId_path: { userId, path } } });
    // 主履历首次打开时自动创建模板
    if (!doc && path === MASTER_PATH) {
      doc = await prisma.mdDocument.create({ data: { userId, path, content: MASTER_TEMPLATE } });
    }
    if (!doc && path === FACTS_PATH) {
      doc = await prisma.mdDocument.create({ data: { userId, path, content: FACTS_TEMPLATE } });
    }
    if (!doc) throw new ApiError(404, "not_found", "文件不存在");
    return ok({ data: { path: doc.path, content: doc.content, updatedAt: doc.updatedAt } });
  }
  const list = await prisma.mdDocument.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: MAX_DOCS,
    select: { path: true, updatedAt: true },
  });
  return ok({ data: list });
});

const putSchema = z.object({ path: z.string().max(300), content: z.string().max(MAX_DOC_CHARS) });

/** PUT：保存（不存在则创建） */
export const PUT = handler(async (req) => {
  const { userId } = await requireUser();
  const input = await parseBody(req, putSchema);
  const path = normalizePath(input.path);
  if (!path) throw new ApiError(400, "invalid_path", "路径不合法");
  const exists = await prisma.mdDocument.findUnique({ where: { userId_path: { userId, path } }, select: { id: true } });
  if (!exists && (await prisma.mdDocument.count({ where: { userId } })) >= MAX_DOCS) {
    throw new ApiError(400, "too_many", `最多保存 ${MAX_DOCS} 个文件`);
  }
  const doc = await prisma.mdDocument.upsert({
    where: { userId_path: { userId, path } },
    update: { content: input.content },
    create: { userId, path, content: input.content },
    select: { path: true, updatedAt: true },
  });
  return ok({ data: doc });
});

/** DELETE ?path=x（主履历不可删除） */
export const DELETE = handler(async (req) => {
  const { userId } = await requireUser();
  const path = pathParam(req);
  if (path === MASTER_PATH || path === FACTS_PATH) throw new ApiError(400, "protected", "该文件不能删除，可以清空内容");
  await prisma.mdDocument.deleteMany({ where: { userId, path } });
  return ok({ data: { path } });
});
