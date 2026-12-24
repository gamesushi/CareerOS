// C 端月卡 / 季卡：Stripe Checkout 一次性付款，按天数发放，不自动续费。
//
// 价格不写在代码或环境变量里：在 Stripe 里给每个 Price 设 lookup_key（见 PASS_PLANS），
// 这里按 lookup_key 查价格。改价时在 Stripe 后台新建 Price 并把 lookup_key 转过去即可，代码不用动。
//
// 发放规则：
//  - 有效期 = max(现在, 原有效期) + 天数（续买顺延，不浪费剩余天数）；
//  - 立即把额度补满到月卡额度（TIERS.p.free），之后每月 1 日由 ensureMonthlyRefill 补满；
//  - stripe_session_id 唯一：webhook 重复投递只发一次。

import type Stripe from "stripe";
import { prisma, Prisma } from "@careeros/db";
import { ApiError } from "@/lib/errors";
import { TIERS } from "@/lib/tokens";
import { appBaseUrl, getStripe } from "./stripe";

export type PassPlan = "month" | "quarter";
export type PassCurrency = "cny" | "usd" | "jpy";

export const PASS_PLANS: Record<PassPlan, { days: number; lookupKeys: Record<PassCurrency, string> }> = {
  month: {
    days: 30,
    lookupKeys: { cny: "pass_month_cny", usd: "pass_month_usd", jpy: "pass_month_jpy" },
  },
  quarter: {
    days: 90,
    lookupKeys: { cny: "pass_quarter_cny", usd: "pass_quarter_usd", jpy: "pass_quarter_jpy" },
  },
};

/** 界面语言 → 结算币种 */
export function currencyForLocale(locale: string | null | undefined): PassCurrency {
  if (locale === "ja") return "jpy";
  if (locale?.startsWith("zh")) return "cny";
  return "usd";
}

function checkoutLocale(locale: string | null | undefined): Stripe.Checkout.SessionCreateParams.Locale {
  if (locale === "ja") return "ja";
  if (locale === "zh-TW") return "zh-TW";
  if (locale?.startsWith("zh")) return "zh";
  return "en";
}

/** 按 lookup_key 取价格（展示与结账共用）。找不到说明 Stripe 后台还没建好。 */
export async function getPassPrice(plan: PassPlan, currency: PassCurrency): Promise<Stripe.Price> {
  const key = PASS_PLANS[plan].lookupKeys[currency];
  const res = await getStripe().prices.list({ lookup_keys: [key], active: true, limit: 1 });
  const price = res.data[0];
  if (!price) throw new ApiError(500, "pass_price_missing", `Stripe 里没有 lookup_key=${key} 的价格`);
  return price;
}

export async function createPassCheckout(params: {
  userId: string;
  email: string | null;
  plan: PassPlan;
  locale: string | null;
}): Promise<{ url: string }> {
  const currency = currencyForLocale(params.locale);
  const price = await getPassPrice(params.plan, currency);
  const base = appBaseUrl();
  const session = await getStripe().checkout.sessions.create({
    mode: "payment",
    line_items: [{ price: price.id, quantity: 1 }],
    // 不指定 payment_method_types：Checkout 会展示 Stripe 后台已开通的方式（银行卡 / 支付宝 / 微信支付等）
    customer_email: params.email ?? undefined,
    client_reference_id: params.userId,
    locale: checkoutLocale(params.locale),
    metadata: { kind: "pass", userId: params.userId, plan: params.plan },
    payment_intent_data: { metadata: { kind: "pass", userId: params.userId, plan: params.plan } },
    success_url: `${base}/settings?pass=success`,
    cancel_url: `${base}/pricing?pass=cancel`,
  });
  if (!session.url) throw new ApiError(500, "stripe_session_url_missing", "Stripe 未返回结账地址");
  return { url: session.url };
}

/** Webhook：付款完成后发放。未付款（异步支付方式还在处理）直接返回，等 async_payment_succeeded 再发。 */
export async function grantPassFromSession(session: Stripe.Checkout.Session): Promise<void> {
  if (session.metadata?.kind !== "pass") return;
  if (session.payment_status !== "paid") return;
  const userId = session.metadata.userId || session.client_reference_id;
  const plan = session.metadata.plan as PassPlan | undefined;
  if (!userId || !plan || !PASS_PLANS[plan]) {
    console.error("[pass] 会话缺少 userId / plan", session.id);
    return;
  }
  const days = PASS_PLANS[plan].days;
  const quota = TIERS.p.free;

  await prisma.$transaction(async (tx) => {
    const already = await tx.passPurchase.findUnique({ where: { stripeSessionId: session.id }, select: { id: true } });
    if (already) return;

    const user = await tx.user.findUnique({ where: { id: userId }, select: { passUntil: true } });
    if (!user) throw new Error(`[pass] 用户不存在 ${userId}`);
    const start = user.passUntil && user.passUntil > new Date() ? user.passUntil : new Date();
    const passUntil = new Date(start.getTime() + days * 86_400_000);

    await tx.passPurchase.create({
      data: {
        userId,
        plan,
        days,
        amount: session.amount_total ?? 0,
        currency: session.currency ?? "",
        stripeSessionId: session.id,
        passUntil,
      },
    });
    await tx.user.update({ where: { id: userId }, data: { passUntil, passPlan: plan } });

    // 额度立即补满到月卡额度
    const bal = await tx.tokenBalance.upsert({
      where: { userId },
      update: { tier: "p" },
      create: { userId, balance: 0, freeQuota: TIERS.c.free, tier: "p" },
      select: { balance: true },
    });
    if (bal.balance < quota) {
      await tx.tokenBalance.update({ where: { userId }, data: { balance: quota } });
      await tx.tokenTransaction.create({
        data: {
          userId,
          delta: quota - bal.balance,
          kind: "grant",
          refType: "pass",
          refId: null,
          balanceAfter: quota,
          note: plan === "month" ? "购买月卡" : "购买季卡",
        },
      });
    }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

/** 给前端展示用：当前用户的月卡状态 */
export async function getPassStatus(userId: string) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { passUntil: true, passPlan: true } });
  const active = !!u?.passUntil && u.passUntil > new Date();
  return { active, passUntil: u?.passUntil?.toISOString() ?? null, plan: u?.passPlan ?? null };
}
