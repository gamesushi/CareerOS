import JSZip from "jszip";
import { MAX_DOC_CHARS } from "./paths";

// 多格式文件 → Markdown。纯 JS 解析，不依赖后台队列。
// 支持：md / txt / docx / pptx / pdf。旧版 .doc / .ppt 为二进制格式，不支持，提示用户另存为新格式。

export const IMPORT_EXTS = ["md", "txt", "docx", "pptx", "pdf"] as const;
export const MAX_IMPORT_BYTES = 15 * 1024 * 1024;

export class ConvertError extends Error {}

function clean(md: string): string {
  return md
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
}

async function docxToMd(buf: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const r = await (mammoth as unknown as {
    convertToMarkdown(i: { buffer: Buffer }): Promise<{ value: string }>;
  }).convertToMarkdown({ buffer: buf });
  return r.value;
}

async function pptxToMd(buf: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buf);
  const slides = Object.keys(zip.files)
    .map((n) => ({ n, m: /^ppt\/slides\/slide(\d+)\.xml$/.exec(n) }))
    .filter((x): x is { n: string; m: RegExpExecArray } => !!x.m)
    .sort((a, b) => Number(a.m[1]) - Number(b.m[1]));
  if (slides.length === 0) throw new ConvertError("未在文件中找到幻灯片");
  const out: string[] = [];
  for (const [i, s] of slides.entries()) {
    const xml = await zip.files[s.n].async("string");
    const paras = [...xml.matchAll(/<a:p>[\s\S]*?<\/a:p>|<a:p [\s\S]*?<\/a:p>/g)]
      .map((p) => [...p[0].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((t) => decodeXml(t[1])).join(""))
      .map((t) => t.trim())
      .filter(Boolean);
    const [title, ...rest] = paras;
    out.push(`## 第 ${i + 1} 页${title ? `：${title}` : ""}\n\n${rest.map((t) => `- ${t}`).join("\n")}`);
  }
  return out.join("\n\n");
}

async function pdfToMd(buf: Buffer): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(pdf, { mergePages: false });
  const pages = Array.isArray(text) ? text : [text];
  const joined = pages.map((t) => t.trim()).filter(Boolean);
  if (joined.length === 0) throw new ConvertError("PDF 里没有可提取的文字（可能是扫描件）");
  return joined.join("\n\n");
}

export async function fileToMarkdown(fileName: string, buf: Buffer): Promise<string> {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  let md: string;
  try {
    switch (ext) {
      case "md":
      case "txt":
        md = buf.toString("utf8");
        break;
      case "docx":
        md = await docxToMd(buf);
        break;
      case "pptx":
        md = await pptxToMd(buf);
        break;
      case "pdf":
        md = await pdfToMd(buf);
        break;
      case "doc":
      case "ppt":
        throw new ConvertError(`旧版 .${ext} 暂不支持，请在 Office 里另存为 .${ext}x 后再上传`);
      default:
        throw new ConvertError(`不支持的文件类型 .${ext}，支持：${IMPORT_EXTS.join(" / ")}`);
    }
  } catch (e) {
    if (e instanceof ConvertError) throw e;
    throw new ConvertError(`解析失败：${e instanceof Error ? e.message : String(e)}`);
  }
  md = clean(md);
  if (!md) throw new ConvertError("文件内容为空");
  return md.slice(0, MAX_DOC_CHARS);
}
