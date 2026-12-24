"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/client";
import { useT } from "@/lib/i18n/provider";

// 每周岗位提醒邮件开关（默认开启）
export function WeeklyDigestToggle({ initial }: { initial: boolean }) {
  const t = useT();
  const [on, setOn] = useState(initial);
  const [saving, setSaving] = useState(false);

  async function toggle(next: boolean) {
    setSaving(true);
    setOn(next);
    const r = await api("/me", { method: "PUT", body: JSON.stringify({ weeklyDigest: next }) });
    setSaving(false);
    if (!r) setOn(!next);
    else toast.success(t("common.saved"));
  }

  return (
    <section className="flex items-center gap-4 rounded-lg border bg-card p-5">
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-semibold">{t("settings.weeklyDigest")}</h2>
        <p className="mt-1 text-xs text-muted-foreground">{t("settings.weeklyDigestDesc")}</p>
      </div>
      <Switch checked={on} disabled={saving} onCheckedChange={toggle} aria-label={t("settings.weeklyDigest")} />
    </section>
  );
}
