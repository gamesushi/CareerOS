"use client";

import { useRef, useState, useEffect } from "react";
import { toast } from "sonner";
import { Send, Check, X, Save } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { api } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Msg = { role: "user" | "assistant"; content: string };

const QUICK_CMDS = [
  { label: "润色", text: "润色这部分，让表达更专业、更有力，保持事实不变。" },
  { label: "精简", text: "精简这部分，删掉冗余，保留关键成果。" },
  { label: "译成日文", text: "把这部分翻译成自然的商务日语，符合日本职场简历习惯。" },
  { label: "译成英文", text: "把这部分翻译成符合美国 ATS 习惯的英文，用动词开头的要点句。" },
  { label: "贴合 JD", text: "对照目标 JD，调整措辞和排序，突出匹配点（不编造）。" },
];

const STORE_KEY = "careeros.ws.chat.v1";
const GAP_PROMPT = "请对照目标 JD 做缺口诊断：哪些要求文档里已有证据，哪些没有；没有的合并成一个编号问题清单问我。";

const REVISED_RE = /<<<REVISED>>>\n?([\s\S]*?)\n?<<<END>>>/;

/** 拆出回复里的修改稿；说明文字去掉标记后展示 */
export function splitReply(content: string): { text: string; revised: string | null } {
  const m = REVISED_RE.exec(content);
  if (!m) return { text: content, revised: null };
  return { text: content.replace(REVISED_RE, "").trim(), revised: m[1].trim() };
}

export function AiPanel({
  doc,
  selection,
  onClearSelection,
  onApply,
  onSaveAs,
  onFactsSaved,
}: {
  doc: string;
  selection: string;
  onClearSelection: () => void;
  /** 采纳修改稿：selection 非空时由父组件替换该段，否则替换全文 */
  onApply: (revised: string) => void;
  onSaveAs: (revised: string) => void;
  /** 新事实已写入 05_事实库.md */
  onFactsSaved?: (added: string[]) => void;
}) {
  const [mode, setMode] = useState<"quick" | "coach">("coach");
  const [jd, setJd] = useState("");
  const [showJd, setShowJd] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ revised: string; original: string } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const restored = useRef(false);

  // 对话和 JD 保存在本机浏览器里，刷新不丢（换设备不同步）
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const o = JSON.parse(raw) as { msgs?: Msg[]; jd?: string };
        if (Array.isArray(o.msgs)) setMsgs(o.msgs.slice(-40));
        if (typeof o.jd === "string") setJd(o.jd);
      }
    } catch {
      /* 忽略损坏的缓存 */
    }
    restored.current = true;
  }, []);
  useEffect(() => {
    if (!restored.current) return;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ msgs: msgs.slice(-40), jd }));
    } catch {
      /* 存储已满则放弃 */
    }
  }, [msgs, jd]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs, busy, pending]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content }];
    setMsgs(next);
    setInput("");
    setBusy(true);
    const r = await api<{ data: { content: string } }>("/md/chat", {
      method: "POST",
      body: JSON.stringify({
        mode,
        doc: doc.slice(0, 60_000),
        selection: selection || undefined,
        jd: jd.trim() || undefined,
        messages: next.slice(-20),
      }),
    });
    setBusy(false);
    if (!r) {
      setMsgs(msgs); // 失败：撤回这条，输入还给用户
      setInput(content);
      return;
    }
    // 上一条 AI 消息是提问，且这条不是预设指令 → 把回答里的事实存进事实库（不阻塞对话）
    const prevAi = [...msgs].reverse().find((m) => m.role === "assistant");
    if (prevAi && /[?？]/.test(prevAi.content) && content !== GAP_PROMPT && !QUICK_CMDS.some((c) => c.text === content)) {
      void api<{ data: { added: string[] } }>("/md/facts", {
        method: "POST",
        silent: true,
        body: JSON.stringify({ question: splitReply(prevAi.content).text, answer: content }),
      }).then((fr) => {
        if (fr?.data.added.length) {
          toast.success(`已记入事实库 ${fr.data.added.length} 条`);
          onFactsSaved?.(fr.data.added);
        }
      });
    }
    const reply = r.data.content;
    setMsgs([...next, { role: "assistant", content: reply }]);
    const { revised } = splitReply(reply);
    if (revised) setPending({ revised, original: selection || doc });
  }

  function accept() {
    if (!pending) return;
    onApply(pending.revised);
    setPending(null);
    toast.success("已写入编辑器");
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-1 border-b p-2">
        {(["coach", "quick"] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={cn(
              "rounded px-2.5 py-1 text-xs",
              mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
            )}
          >
            {m === "coach" ? "1v1 精修" : "快捷指令"}
          </button>
        ))}
        <button onClick={() => setShowJd((v) => !v)} className="ml-auto text-xs text-muted-foreground hover:text-foreground">
          {jd.trim() ? "目标 JD ✓" : "挂载 JD"}
        </button>
      </div>
      {showJd && (
        <textarea
          value={jd}
          onChange={(e) => setJd(e.target.value)}
          maxLength={8000}
          placeholder="粘贴目标岗位的 JD，AI 会对照它给建议"
          className="h-28 resize-none border-b bg-background p-2 text-xs outline-none"
        />
      )}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-sm">
        {msgs.length === 0 && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {mode === "coach"
              ? "像和猎头聊天一样打磨简历：在左侧选中一段经历，点「精修这段」，AI 会先诊断、再追问细节，达成共识后给出修改稿。"
              : "选中文字或不选（作用于全文），点下方指令或直接输入。"}
          </p>
        )}
        {msgs.map((m, i) => {
          const { text } = m.role === "assistant" ? splitReply(m.content) : { text: m.content };
          return (
            <div key={i} className={cn("rounded-lg px-3 py-2", m.role === "user" ? "whitespace-pre-wrap" : "",m.role === "user" ? "ml-6 bg-primary/10" : "mr-6 bg-muted")}>
              {m.role === "assistant" ? (
                <div className="space-y-2 [&_li]:ml-4 [&_ol]:list-decimal [&_ul]:list-disc [&_p]:leading-relaxed">
                  <ReactMarkdown>{text || "（见下方修改稿）"}</ReactMarkdown>
                </div>
              ) : (
                text
              )}
            </div>
          );
        })}
        {busy && <div className="mr-6 rounded-lg bg-muted px-3 py-2 text-muted-foreground">思考中…</div>}
        {pending && (
          <div className="space-y-2 rounded-lg border p-2">
            <p className="text-xs font-medium">修改稿对比（{selection ? "选中段落" : "全文"}）</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-red-50 p-2 text-red-900 dark:bg-red-950/40 dark:text-red-200">{pending.original}</pre>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-green-50 p-2 text-green-900 dark:bg-green-950/40 dark:text-green-200">{pending.revised}</pre>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={accept}>
                <Check className="mr-1 size-3.5" />采纳
              </Button>
              <Button size="sm" variant="outline" onClick={() => onSaveAs(pending.revised)}>
                <Save className="mr-1 size-3.5" />另存为定制简历
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPending(null)}>
                <X className="mr-1 size-3.5" />放弃
              </Button>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <div className="space-y-2 border-t p-2">
        {selection && (
          <div className="flex items-start gap-1 rounded bg-amber-50 p-1.5 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <span className="line-clamp-2 flex-1">焦点：{selection}</span>
            <button onClick={onClearSelection} aria-label="清除选中">
              <X className="size-3.5" />
            </button>
          </div>
        )}
        {mode === "quick" && (
          <div className="flex flex-wrap gap-1">
            {QUICK_CMDS.map((c) => (
              <button key={c.label} disabled={busy} onClick={() => send(c.text)} className="rounded-full border px-2 py-0.5 text-xs hover:bg-muted disabled:opacity-50">
                {c.label}
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-1">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(input);
              }
            }}
            maxLength={4000}
            rows={2}
            placeholder={mode === "coach" ? "和导师聊聊这段经历…（Enter 发送）" : "输入指令…（Enter 发送）"}
            className="min-h-0 flex-1 resize-none rounded-md border bg-background p-2 text-sm outline-none"
          />
          <Button size="icon" disabled={busy || !input.trim()} onClick={() => send(input)} aria-label="发送">
            <Send className="size-4" />
          </Button>
        </div>
        {mode === "coach" && jd.trim() && (
          <button disabled={busy} onClick={() => send(GAP_PROMPT)} className="rounded-md border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50">
            对照 JD 诊断缺口并向我提问
          </button>
        )}
        {msgs.length > 0 && (
          <button onClick={() => { setMsgs([]); setPending(null); }} className="text-xs text-muted-foreground hover:text-foreground">
            清空对话
          </button>
        )}
      </div>
    </div>
  );
}
