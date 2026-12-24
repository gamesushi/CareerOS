"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export type CvStyle = "plain" | "cn" | "jp" | "us";

// 中 / 日 / 美三套版式：同一份 Markdown，只换样式。
// 打印时只显示 .cv-print 区域（见 <style> 里的 @media print）。
const CSS = `
.cv-print{background:#fff;color:#111;margin:0 auto;box-sizing:border-box}
.cv-print h1{font-size:1.6em;margin:0 0 .6em}
.cv-print h2{font-size:1.15em;margin:1.2em 0 .5em}
.cv-print h3{font-size:1em;margin:.9em 0 .3em}
.cv-print p{margin:.3em 0;line-height:1.6}
.cv-print ul{margin:.3em 0;padding-left:1.3em;list-style:disc}
.cv-print li{margin:.15em 0;line-height:1.55}
.cv-print table{border-collapse:collapse;width:100%}
.cv-print th,.cv-print td{border:1px solid #999;padding:4px 8px;text-align:left}
.cv-plain{padding:24px;font-family:system-ui,sans-serif;font-size:14px}
.cv-cn{width:794px;max-width:100%;padding:36px 44px;font-family:"PingFang SC","Microsoft YaHei",sans-serif;font-size:13px}
.cv-cn h1{text-align:center;font-size:1.9em;letter-spacing:.2em}
.cv-cn h2{border-left:4px solid #1d4ed8;padding-left:8px;color:#1d4ed8;background:#eff6ff}
.cv-jp{width:794px;max-width:100%;padding:36px 44px;font-family:"Hiragino Mincho ProN","Yu Mincho","MS PMincho",serif;font-size:12.5px}
.cv-jp h1{text-align:center;font-size:1.7em;letter-spacing:.5em;border-bottom:2px solid #111;padding-bottom:.3em}
.cv-jp h2{border:1px solid #111;padding:2px 8px;font-weight:600}
.cv-jp h3{border-bottom:1px dotted #111}
.cv-us{width:794px;max-width:100%;padding:36px 48px;font-family:Arial,Helvetica,sans-serif;font-size:12px}
.cv-us h1{font-size:1.8em;margin-bottom:.2em}
.cv-us h2{text-transform:uppercase;font-size:1em;border-bottom:1px solid #111;letter-spacing:.05em}
.cv-us h3{font-size:1em}
@media print{
  @page{margin:12mm}
  body *{visibility:hidden}
  .cv-print,.cv-print *{visibility:visible}
  .cv-print{position:absolute;left:0;top:0;width:100%!important;padding:0!important}
}
`;

export function CvPreview({ markdown, style }: { markdown: string; style: CvStyle }) {
  return (
    <>
      <style>{CSS}</style>
      <div className={`cv-print cv-${style} shadow-sm`}>
        {/* react-markdown 默认不渲染原始 HTML，无 XSS 风险 */}
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown || "_（空文档）_"}</ReactMarkdown>
      </div>
    </>
  );
}
