import JSZip from "jszip";
import { prisma } from "@careeros/db";
import { handler, requireUser } from "@/lib/api";

export const runtime = "nodejs";

/** GET：把全部 .md 打成 ZIP 下载（本地备份 / 放进 Git） */
export const GET = handler(async () => {
  const { userId } = await requireUser();
  const docs = await prisma.mdDocument.findMany({ where: { userId }, select: { path: true, content: true } });
  const zip = new JSZip();
  for (const d of docs) zip.file(d.path, d.content);
  const buf = await zip.generateAsync({ type: "uint8array" });
  return new Response(buf as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="careeros-markdown.zip"`,
      "Cache-Control": "no-store",
    },
  });
});
