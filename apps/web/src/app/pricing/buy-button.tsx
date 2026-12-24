"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/provider";

// 购买月卡 / 季卡：已登录直接跳 Stripe 结账页；未登录先去注册，注册后回到价格页
export function BuyButton({ plan, label, primary }: { plan: "month" | "quarter"; label: string; primary?: boolean }) {
  const t = useT();
  const [loading, setLoading] = useState(false);

  async function buy() {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/billing/pass/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      if (res.status === 401) {
        window.location.href = "/register?next=/pricing";
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        toast.error(data?.error?.message ?? t("pricing.checkoutFailed"));
        return;
      }
      window.location.href = data.url;
    } catch {
      toast.error(t("pricing.checkoutFailed"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button className="w-full" variant={primary ? "default" : "outline"} disabled={loading} onClick={buy}>
      {loading ? t("pricing.redirecting") : label}
    </Button>
  );
}
