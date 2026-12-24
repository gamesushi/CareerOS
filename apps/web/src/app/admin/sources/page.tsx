import { listSourceHealthStatus, type SourceStatus } from "@/lib/admin/sources";

export const dynamic = "force-dynamic";

const STATUS: Record<SourceStatus, { label: string; cls: string }> = {
  broken: { label: "不可用", cls: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300" },
  warning: { label: "有失败", cls: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300" },
  ok: { label: "正常", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" },
  unknown: { label: "未检查", cls: "bg-muted text-muted-foreground" },
};

const fmt = (d: Date | null) => (d ? d.toLocaleString("zh-CN", { hour12: false }) : "—");

export default async function AdminSourcesPage() {
  const rows = await listSourceHealthStatus();
  const count = (s: SourceStatus) => rows.filter((r) => r.status === s).length;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">来源健康</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          每 6 小时对每个来源取一页做体检（需要浏览器的来源不检查），监测任务每次真实抓取也会记录。
          连续失败 3 次以上算「不可用」，用户选来源时会看到提示。之前有岗位、体检突然返回 0 条，也算失败。
        </p>
      </header>

      <div className="flex flex-wrap gap-3 text-sm">
        {(["broken", "warning", "unknown", "ok"] as const).map((s) => (
          <span key={s} className={`rounded-full px-3 py-1 font-medium ${STATUS[s].cls}`}>
            {STATUS[s].label} {count(s)}
          </span>
        ))}
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2">来源</th>
              <th className="px-3 py-2">地区</th>
              <th className="px-3 py-2">状态</th>
              <th className="px-3 py-2 text-right">连续失败</th>
              <th className="px-3 py-2 text-right">最近条数</th>
              <th className="px-3 py-2">最近成功</th>
              <th className="px-3 py-2">最近体检</th>
              <th className="px-3 py-2">最近错误</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t align-top">
                <td className="px-3 py-2">
                  <div className="font-medium">{r.label}</div>
                  <div className="font-mono text-xs text-muted-foreground">{r.id}</div>
                </td>
                <td className="px-3 py-2">{r.region}</td>
                <td className="px-3 py-2">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{r.consecutiveFailures}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.lastCount ?? "—"}</td>
                <td className="px-3 py-2 text-xs">{fmt(r.lastOkAt)}</td>
                <td className="px-3 py-2 text-xs">{fmt(r.lastProbeAt)}</td>
                <td className="max-w-xs break-words px-3 py-2 text-xs text-muted-foreground">{r.lastError ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
