import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { normalizePath, toMdName, MASTER_PATH } from "./paths";
import { fileToMarkdown, ConvertError } from "./convert";
import { splitReply } from "@/components/workspace/ai-panel";

describe("normalizePath", () => {
  it("接受主履历和三个文件夹下的 md", () => {
    expect(normalizePath(MASTER_PATH)).toBe(MASTER_PATH);
    expect(normalizePath("01_工作笔记/a.md")).toBe("01_工作笔记/a.md");
    expect(normalizePath("04_定制简历\\x.md")).toBe("04_定制简历/x.md");
  });
  it("拒绝越界、多级、非 md、隐藏文件", () => {
    for (const p of ["../etc/passwd", "05_x/a.md", "01_工作笔记/a.txt", "01_工作笔记/../a.md", "01_工作笔记/a/b.md", "01_工作笔记/.md", "01_工作笔记/.x.md", ""]) {
      expect(normalizePath(p)).toBeNull();
    }
  });
  it("toMdName 清理非法字符", () => {
    expect(toMdName("周报:2026/12?.docx")).toBe("周报_2026_12_.md");
  });
});

describe("fileToMarkdown", () => {
  it("md/txt 原样（规整空行）", async () => {
    expect(await fileToMarkdown("a.md", Buffer.from("# T\n\n\n\nx\r\n"))).toBe("# T\n\nx");
  });
  it("pptx 按页提取标题与要点", async () => {
    const zip = new JSZip();
    zip.file("ppt/slides/slide2.xml", `<p><a:p><a:r><a:t>第二页</a:t></a:r></a:p></p>`);
    zip.file("ppt/slides/slide1.xml", `<p><a:p><a:r><a:t>项目总结 &amp; 复盘</a:t></a:r></a:p><a:p><a:r><a:t>转化率 +20%</a:t></a:r></a:p></p>`);
    const buf = Buffer.from(await zip.generateAsync({ type: "uint8array" }));
    const md = await fileToMarkdown("x.pptx", buf);
    expect(md).toContain("## 第 1 页：项目总结 & 复盘");
    expect(md).toContain("- 转化率 +20%");
    expect(md.indexOf("第 1 页")).toBeLessThan(md.indexOf("第 2 页"));
  });
  it("旧版 .doc/.ppt 与未知类型给出明确错误", async () => {
    await expect(fileToMarkdown("a.doc", Buffer.from("x"))).rejects.toBeInstanceOf(ConvertError);
    await expect(fileToMarkdown("a.exe", Buffer.from("x"))).rejects.toBeInstanceOf(ConvertError);
  });
  it("空内容报错", async () => {
    await expect(fileToMarkdown("a.md", Buffer.from("  \n "))).rejects.toBeInstanceOf(ConvertError);
  });
});

describe("splitReply", () => {
  it("拆出修改稿", () => {
    const r = splitReply("说明\n<<<REVISED>>>\n- 新\n<<<END>>>");
    expect(r.revised).toBe("- 新");
    expect(r.text).toBe("说明");
  });
  it("无标记时 revised 为 null", () => {
    expect(splitReply("只是聊天").revised).toBeNull();
  });
});
