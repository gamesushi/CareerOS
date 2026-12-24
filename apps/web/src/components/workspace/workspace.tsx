"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Download, FilePlus, FileUp, FileText, Folder, Printer, Trash2, MessageSquareQuote } from "lucide-react";
import { api } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FOLDERS, MASTER_PATH, FACTS_PATH } from "@/lib/md/paths";
import { AiPanel } from "./ai-panel";
import { CvPreview, type CvStyle } from "./cv-preview";

type FileItem = { path: string; updatedAt: string };
type View = "source" | CvStyle;
type Sel = { start: number; end: number; text: string };

const VIEWS: { key: View; label: string }[] = [
  { key: "source", label: "MD 源码" },
  { key: "plain", label: "预览" },
  { key: "cn", label: "中国格式" },
  { key: "jp", label: "日本格式" },
  { key: "us", label: "美国格式" },
];

const IMPORT_ACCEPT = ".md,.txt,.docx,.pptx,.pdf";

export function Workspace() {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [current, setCurrent] = useState<string>(MASTER_PATH);
  const [content, setContent] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving">("saved");
  const [view, setView] = useState<View>("source");
  const [sel, setSel] = useState<Sel | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showTree, setShowTree] = useState(true);

  const dirtyRef = useRef(false);
  const contentRef = useRef("");
  const pathRef = useRef(MASTER_PATH);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refreshList = useCallback(async () => {
    const r = await api<{ data: FileItem[] }>("/md", { silent: true });
    if (r) setFiles(r.data);
  }, []);

  const save = useCallback(async () => {
    if (!dirtyRef.current) return true;
    if (timerRef.current) clearTimeout(timerRef.current);
    const path = pathRef.current;
    const text = contentRef.current;
    setSaveState("saving");
    const r = await api("/md", { method: "PUT", body: JSON.stringify({ path, content: text }) });
    if (!r) {
      setSaveState("dirty");
      return false;
    }
    // 保存期间内容又变了：保持 dirty，等下一轮
    if (contentRef.current === text && pathRef.current === path) {
      dirtyRef.current = false;
      setSaveState("saved");
    }
    return true;
  }, []);

  const open = useCallback(
    async (path: string) => {
      if (!(await save())) return;
      setLoaded(false);
      const r = await api<{ data: { content: string } }>(`/md?path=${encodeURIComponent(path)}`);
      if (!r) {
        setLoaded(true);
        return;
      }
      pathRef.current = path;
      contentRef.current = r.data.content;
      dirtyRef.current = false;
      setCurrent(path);
      setContent(r.data.content);
      setSel(null);
      setSaveState("saved");
      setLoaded(true);
      void refreshList();
    },
    [save, refreshList],
  );

  useEffect(() => {
    void open(MASTER_PATH);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 离开页面前提醒 + 尽力保存
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [save]);

  function edit(next: string) {
    contentRef.current = next;
    dirtyRef.current = true;
    setContent(next);
    setSaveState("dirty");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => void save(), 1200);
  }

  function onSelect() {
    const ta = taRef.current;
    if (!ta) return;
    const { selectionStart: s, selectionEnd: e } = ta;
    if (e > s) setSel({ start: s, end: e, text: ta.value.slice(s, e) });
  }

  function applyRevised(revised: string) {
    const cur = contentRef.current;
    if (sel) {
      let at = cur.slice(sel.start, sel.end) === sel.text ? sel.start : cur.indexOf(sel.text);
      if (at < 0) {
        toast.error("原段落已被改动，找不到替换位置。请重新选中后再试");
        return;
      }
      edit(cur.slice(0, at) + revised + cur.slice(at + sel.text.length));
      setSel(null);
    } else {
      edit(revised);
    }
    setView("source");
  }

  async function saveAsResume(revised: string) {
    const stamp = new Date().toISOString().slice(0, 10);
    const name = window.prompt("另存为 04_定制简历 下的文件名", `定制简历-${stamp}`);
    if (!name) return;
    const safe = name.replace(/\.md$/i, "").replace(/[\\/:*?"<>|]/g, "_").slice(0, 100);
    const path = `04_定制简历/${safe}.md`;
    // 有选中段落时，修改稿只是片段：把整份文档里该段替换后另存
    let body = revised;
    if (sel && contentRef.current.includes(sel.text)) body = contentRef.current.replace(sel.text, revised);
    const r = await api("/md", { method: "PUT", body: JSON.stringify({ path, content: body }) });
    if (r) {
      toast.success(`已保存：${path}`);
      void refreshList();
    }
  }

  async function newFile(dir: string) {
    const name = window.prompt(`在「${dir}」下新建文件，文件名：`, dir === "01_工作笔记" ? new Date().toISOString().slice(0, 10) : "");
    if (!name) return;
    const safe = name.replace(/\.md$/i, "").replace(/[\\/:*?"<>|]/g, "_").slice(0, 100);
    const path = `${dir}/${safe}.md`;
    if (files.some((f) => f.path === path)) {
      toast.error("同名文件已存在");
      return;
    }
    if (!(await save())) return;
    const r = await api("/md", { method: "PUT", body: JSON.stringify({ path, content: `# ${safe}\n\n` }) });
    if (r) {
      await refreshList();
      await open(path);
    }
  }

  async function remove(path: string) {
    if (!window.confirm(`删除 ${path}？此操作不可恢复。`)) return;
    const r = await api(`/md?path=${encodeURIComponent(path)}`, { method: "DELETE" });
    if (!r) return;
    if (path === pathRef.current) {
      dirtyRef.current = false;
      await open(MASTER_PATH);
    } else void refreshList();
  }

  async function upload(list: FileList | File[]) {
    const arr = Array.from(list);
    if (arr.length === 0) return;
    setUploading(true);
    const fd = new FormData();
    arr.forEach((f) => fd.append("files", f));
    try {
      const res = await fetch("/api/v1/md/import", { method: "POST", body: fd });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(body?.error?.message ?? `上传失败（${res.status}）`);
        return;
      }
      const results = body.data as { fileName: string; path?: string; error?: string }[];
      const okN = results.filter((r) => r.path).length;
      if (okN) toast.success(`已转换 ${okN} 个文件为 Markdown`);
      results.filter((r) => r.error).forEach((r) => toast.error(`${r.fileName}：${r.error}`));
      await refreshList();
      const first = results.find((r) => r.path)?.path;
      if (first) await open(first);
    } catch {
      toast.error("网络连接失败，请重试");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function downloadMd() {
    const url = URL.createObjectURL(new Blob([contentRef.current], { type: "text/markdown;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = pathRef.current.split("/").pop() ?? "document.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  const byDir = (dir: string) => files.filter((f) => f.path.startsWith(`${dir}/`)).sort((a, b) => a.path.localeCompare(b.path));
  const hasMaster = files.some((f) => f.path === MASTER_PATH) || current === MASTER_PATH;
  const cvView = view !== "source" && view !== "plain";

  return (
    <div className="flex h-[calc(100vh-3rem)] min-h-[520px] overflow-hidden rounded-lg border bg-background">
      {/* 左：文件树 */}
      {showTree && (
        <aside
          className={cn("flex w-60 shrink-0 flex-col border-r", dragOver && "bg-primary/5")}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            void upload(e.dataTransfer.files);
          }}
        >
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-2 text-sm">
            {hasMaster && (
              <FileRow path={MASTER_PATH} label="03_主工作履历.md" active={current === MASTER_PATH} onOpen={open} />
            )}
            <FileRow path={FACTS_PATH} label="05_事实库.md" active={current === FACTS_PATH} onOpen={open} />
            {FOLDERS.map((f) => (
              <div key={f.dir}>
                <div className="flex items-center gap-1 px-1 py-0.5 text-xs font-medium text-muted-foreground">
                  <Folder className="size-3.5" />
                  <span className="flex-1 truncate">{f.dir}</span>
                  <button onClick={() => newFile(f.dir)} aria-label={`在 ${f.dir} 新建`} className="hover:text-foreground">
                    <FilePlus className="size-3.5" />
                  </button>
                </div>
                {byDir(f.dir).map((it) => (
                  <FileRow
                    key={it.path}
                    path={it.path}
                    label={it.path.slice(f.dir.length + 1)}
                    active={current === it.path}
                    onOpen={open}
                    onDelete={remove}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="space-y-1 border-t p-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={IMPORT_ACCEPT}
              hidden
              onChange={(e) => e.target.files && void upload(e.target.files)}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex w-full flex-col items-center gap-1 rounded-md border border-dashed p-3 text-xs text-muted-foreground hover:bg-muted disabled:opacity-60"
            >
              <FileUp className="size-4" />
              {uploading ? "转换中…" : "拖拽或点击上传，自动转 MD"}
              <span className="text-[10px]">PPTX / DOCX / PDF / MD / TXT</span>
            </button>
            <a href="/api/v1/md/export" className="flex items-center justify-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted">
              <Download className="size-3.5" />全部导出为 ZIP
            </a>
          </div>
        </aside>
      )}

      {/* 中：编辑器 / 预览 */}
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-1 border-b px-2 py-1.5">
          <button onClick={() => setShowTree((v) => !v)} className="mr-1 rounded px-1.5 py-1 text-xs text-muted-foreground hover:bg-muted" aria-label="折叠文件树">
            {showTree ? "◀" : "▶"}
          </button>
          {VIEWS.map((v) => (
            <button
              key={v.key}
              onClick={() => setView(v.key)}
              className={cn("rounded px-2.5 py-1 text-xs", view === v.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
            >
              {v.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1 border-b px-3 py-1">
          <span className="mr-auto truncate text-xs text-muted-foreground">
            {current} · {saveState === "saved" ? "已保存" : saveState === "saving" ? "保存中…" : "未保存"}
          </span>
          {view === "source" && (
            <Button
              size="sm"
              variant="outline"
              disabled={!sel}
              title="先在编辑器里选中一段文字"
              onClick={() => toast.info("已把选中段落交给右侧 AI，直接在右侧开聊")}
            >
              <MessageSquareQuote className="mr-1 size-3.5" />精修这段
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={downloadMd} aria-label="下载 md">
            <FileText className="mr-1 size-3.5" />.md
          </Button>
          {cvView && (
            <Button size="sm" variant="ghost" onClick={() => window.print()}>
              <Printer className="mr-1 size-3.5" />导出 PDF
            </Button>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-auto bg-muted/30">
          {!loaded ? (
            <p className="p-4 text-sm text-muted-foreground">加载中…</p>
          ) : view === "source" ? (
            <textarea
              ref={taRef}
              value={content}
              onChange={(e) => edit(e.target.value)}
              onSelect={onSelect}
              spellCheck={false}
              maxLength={200_000}
              className="h-full w-full resize-none bg-background p-4 font-mono text-sm leading-relaxed outline-none"
            />
          ) : (
            <div className="p-4">
              <CvPreview markdown={content} style={view as CvStyle} />
              {cvView && <p className="mt-3 text-center text-xs text-muted-foreground print:hidden">格式只改变版式；要把内容改写成日文/英文，请在右侧用「译成日文/英文」。</p>}
            </div>
          )}
        </div>
      </section>

      {/* 右：AI */}
      <aside className="w-[340px] shrink-0 border-l">
        <AiPanel
          doc={content}
          selection={sel?.text ?? ""}
          onClearSelection={() => setSel(null)}
          onApply={applyRevised}
          onSaveAs={saveAsResume}
          onFactsSaved={() => {
            // 正在看事实库时刷新内容（先存当前编辑，避免覆盖）
            if (pathRef.current === FACTS_PATH && !dirtyRef.current) void open(FACTS_PATH);
          }}
        />
      </aside>
    </div>
  );
}

function FileRow({
  path,
  label,
  active,
  onOpen,
  onDelete,
}: {
  path: string;
  label: string;
  active: boolean;
  onOpen: (p: string) => void;
  onDelete?: (p: string) => void;
}) {
  return (
    <div className={cn("group flex items-center rounded px-1.5 py-1", active ? "bg-primary/10 font-medium" : "hover:bg-muted")}>
      <button onClick={() => onOpen(path)} className="flex-1 truncate text-left text-xs" title={path}>
        {label}
      </button>
      {onDelete && (
        <button onClick={() => onDelete(path)} aria-label={`删除 ${label}`} className="hidden text-muted-foreground hover:text-destructive group-hover:block">
          <Trash2 className="size-3.5" />
        </button>
      )}
    </div>
  );
}
