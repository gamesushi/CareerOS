import type { Metadata } from "next";
import Link from "next/link";
import { unstable_cache } from "next/cache";
import { getT, getLocale } from "@/lib/i18n/server";
import { currencyForLocale, getPassPrice, type PassCurrency, type PassPlan } from "@/lib/billing/pass";
import { BuyButton } from "./buy-button";

export const metadata: Metadata = {
  title: "Pricing · uCareerOS",
  description: "Free monthly allowance, or a 30 / 90-day pass for an active job search. No auto-renewal.",
};

// Stripe 价格取不到（未配置或网络问题）时展示的兜底价，需与 Stripe 后台保持一致
const FALLBACK: Record<PassCurrency, Record<PassPlan, number>> = {
  cny: { month: 3900, quarter: 8900 },
  usd: { month: 999, quarter: 2499 },
  jpy: { month: 1480, quarter: 3980 },
};
const ZERO_DECIMAL = new Set(["jpy"]);

const loadPrices = unstable_cache(
  async (currency: PassCurrency) => {
    const out: Record<PassPlan, number> = { ...FALLBACK[currency] };
    for (const plan of ["month", "quarter"] as const) {
      try {
        const p = await getPassPrice(plan, currency);
        if (typeof p.unit_amount === "number") out[plan] = p.unit_amount;
      } catch {
        /* 用兜底价 */
      }
    }
    return out;
  },
  ["pass-prices"],
  { revalidate: 3600 },
);

function fmt(amount: number, currency: PassCurrency, locale: string) {
  const value = ZERO_DECIMAL.has(currency) ? amount : amount / 100;
  return new Intl.NumberFormat(locale, { style: "currency", currency: currency.toUpperCase(), maximumFractionDigits: ZERO_DECIMAL.has(currency) ? 0 : 2 }).format(value);
}

export default async function PricingPage() {
  const t = await getT();
  const locale = await getLocale();
  const currency = currencyForLocale(locale);
  const prices = await loadPrices(currency);
  const loc = locale === "ja" ? "ja-JP" : locale.startsWith("zh") ? "zh-CN" : "en-US";

  const plans = [
    { id: "free" as const, name: t("pricing.free"), price: fmt(0, currency, loc), per: t("pricing.perMonth"), items: [t("pricing.freeI1"), t("pricing.freeI2"), t("pricing.freeI3")] },
    { id: "month" as const, name: t("pricing.month"), price: fmt(prices.month, currency, loc), per: t("pricing.per30"), items: [t("pricing.passI1"), t("pricing.passI2"), t("pricing.passI3"), t("pricing.passI4")] },
    { id: "quarter" as const, name: t("pricing.quarter"), price: fmt(prices.quarter, currency, loc), per: t("pricing.per90"), items: [t("pricing.passI1"), t("pricing.passI2"), t("pricing.passI3"), t("pricing.quarterI4")], badge: t("pricing.recommended") },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-14">
      <div className="text-center">
        <h1 className="text-3xl font-extrabold tracking-tight">{t("pricing.title")}</h1>
        <p className="mt-3 text-muted-foreground">{t("pricing.subtitle")}</p>
      </div>
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {plans.map((p) => (
          <div key={p.id} className={`relative flex flex-col rounded-2xl border bg-card p-6 ${p.id === "quarter" ? "border-primary shadow-lg" : ""}`}>
            {"badge" in p && p.badge && (
              <span className="absolute -top-3 left-6 rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">{p.badge}</span>
            )}
            <h2 className="text-lg font-bold">{p.name}</h2>
            <p className="mt-3">
              <span className="text-3xl font-extrabold">{p.price}</span>
              <span className="ml-1 text-sm text-muted-foreground">{p.per}</span>
            </p>
            <ul className="mt-5 flex-1 space-y-2 text-sm">
              {p.items.map((i) => (
                <li key={i} className="flex gap-2"><span className="text-emerald-600">✓</span><span>{i}</span></li>
              ))}
            </ul>
            <div className="mt-6">
              {p.id === "free" ? (
                <Link href="/register" className="block rounded-md border px-4 py-2 text-center text-sm font-medium hover:bg-muted">
                  {t("pricing.startFree")}
                </Link>
              ) : (
                <BuyButton plan={p.id} label={t("pricing.buy")} primary={p.id === "quarter"} />
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-8 text-center text-xs text-muted-foreground">{t("pricing.note")}</p>
    </div>
  );
}
