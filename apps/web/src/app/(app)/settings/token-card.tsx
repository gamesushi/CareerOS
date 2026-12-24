"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/provider";

type Price = {
  model: string;
  label: string;
  inPer1k: number;
  outPer1k: number;
  currency: string;
};

type Txn = {
  id: string;
  delta: number;
  kind: string;
  refType: string | null;
  balanceAfter: number;
  note: string | null;
  createdAt: string;
};

// 每种操作大约消耗多少额度（与 lib/tokens.ts 的 BALANCE_EST 一致，只用于换算“还能做几次”）
const COST = { resume: 9000, parse: 6000, jd: 5000 } as const;

// 设置页额度卡片：主数字是“本月还能做几次”，原始 token 数、价格、流水放在“详情”里。
// 旧版直接展示 token 数，用户无法判断够不够用。
export function TokenCard(props: {
  balance: number;
  tier: string;
  tierLabel: string;
  freeQuota: number;
  dailyCap: number;
  dailyUsed: number;
  dailyRemaining: number;
  prices: Price[];
  transactions: Txn[];
}) {
  const t = useT();
  const { balance, tier, freeQuota, dailyCap, dailyUsed, dailyRemaining, prices, transactions } = props;
  const [showDetail, setShowDetail] = useState(false);

  const usable = Math.min(balance, dailyRemaining);
  const counts = [
    { label: t("tokens.useResume"), n: Math.floor(balance / COST.resume) },
    { label: t("tokens.useParse"), n: Math.floor(balance / COST.parse) },
    { label: t("tokens.useJd"), n: Math.floor(balance / COST.jd) },
  ];
  const dailyPct = dailyCap > 0 ? Math.min(100, Math.round((dailyUsed / dailyCap) * 100)) : 0;
  const kindLabel = (k: string, refType: string | null) =>
    refType === "monthly_refill" ? t("tokens.kindRefill") : t(`tokens.kind.${k}`);

  return (
    <section className="rounded-lg border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{t("tokens.title")}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {tier === "b" ? t("tokens.descB") : t("tokens.descC", { free: freeQuota.toLocaleString() })}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
          {props.tierLabel}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        {counts.map((c) => (
          <div key={c.label} className="rounded-md border p-3 text-center">
            <p className="text-2xl font-bold tabular-nums">{c.n}</p>
            <p className="mt-1 text-xs text-muted-foreground">{c.label}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{t("tokens.orHint")}</p>

      {usable < COST.resume && (
        <p className="mt-3 rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          {balance < COST.resume ? t("tokens.lowBalance") : t("tokens.dailyReached")}
        </p>
      )}

      <div className="mt-4">
        <div className="mb-1 flex justify-between text-xs text-muted-foreground">
          <span>{t("tokens.today", { used: dailyUsed.toLocaleString(), cap: dailyCap.toLocaleString() })}</span>
          <span>{dailyPct}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={`h-full rounded-full ${dailyPct >= 100 ? "bg-amber-500" : "bg-emerald-500"}`}
            style={{ width: `${dailyPct}%` }}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowDetail((v) => !v)}
        className="mt-4 text-sm font-medium text-primary hover:underline"
      >
        {showDetail ? t("tokens.hideDetail") : t("tokens.showDetail")}
      </button>

      {showDetail && (
        <div className="mt-3 space-y-4">
          <p className="text-sm">
            {t("tokens.rawBalance", { balance: balance.toLocaleString(), free: freeQuota.toLocaleString() })}
          </p>
          {prices.length > 0 && (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-xs">
                <thead className="bg-muted text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">{t("tokens.model")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("tokens.inPrice")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("tokens.outPrice")}</th>
                  </tr>
                </thead>
                <tbody>
                  {prices.map((p) => (
                    <tr key={p.model} className="border-t">
                      <td className="px-3 py-2">{p.label}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{p.inPer1k.toFixed(4)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{p.outPer1k.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div>
            <h3 className="mb-2 text-sm font-medium text-muted-foreground">{t("tokens.history")}</h3>
            {transactions.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t("tokens.noHistory")}</p>
            ) : (
              <ul className="divide-y rounded-md border text-sm">
                {transactions.map((tx) => (
                  <li key={tx.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className={`tabular-nums font-medium ${tx.delta < 0 ? "text-rose-600" : "text-emerald-600"}`}>
                      {tx.delta > 0 ? "+" : ""}
                      {tx.delta.toLocaleString()}
                    </span>
                    <span className="text-muted-foreground">{kindLabel(tx.kind, tx.refType)}</span>
                    <span className="max-w-[8rem] truncate text-xs text-muted-foreground">{tx.note ?? ""}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {new Date(tx.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
