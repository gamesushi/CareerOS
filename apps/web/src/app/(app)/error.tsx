"use client";

import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/provider";

// 应用内错误页：保留侧栏，给出重试和退出登录两个出口
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center">
      <h1 className="text-lg font-semibold">{t("errorPage.title")}</h1>
      <p className="max-w-md text-sm text-muted-foreground">{t("errorPage.desc")}</p>
      {error.digest && <p className="text-xs text-muted-foreground">ID: {error.digest}</p>}
      <div className="flex gap-2">
        <Button onClick={reset}>{t("errorPage.retry")}</Button>
        <Button variant="outline" onClick={() => void signOut({ callbackUrl: "/login" })}>
          {t("errorPage.signOut")}
        </Button>
      </div>
    </div>
  );
}
