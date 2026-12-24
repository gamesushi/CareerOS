// Stripe 客户端：懒加载、应用 base URL。月卡 / 季卡的结账与发放在 ./pass.ts。
// stripe SDK 仅在 Node 运行时使用；本模块不要被 edge runtime 路由直接 import。

import Stripe from "stripe";
import { ApiError } from "@/lib/errors";

let _stripe: Stripe | null = null;

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new ApiError(500, "stripe_not_configured", "Stripe 未配置（缺少 STRIPE_SECRET_KEY）");
  }
  if (!_stripe) {
    // apiVersion 固定为 SDK 内置版本，避免 SDK 升级后默认版本漂移导致类型/字段不一致。
    _stripe = new Stripe(key, { apiVersion: "2025-08-27.basil", typescript: true });
  }
  return _stripe;
}

/** 应用对外 base URL：用于拼接 success/cancel 回跳地址。 */
export function appBaseUrl(): string {
  if (process.env.APP_BASE_URL) return process.env.APP_BASE_URL.replace(/\/$/, "");
  return process.env.NODE_ENV === "production" ? "https://ucareeros.com" : "http://localhost:3000";
}
