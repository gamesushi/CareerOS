"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/provider";

// 根级错误页：服务端或渲染异常时显示，避免 Next 默认白屏
export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-xl font-semibold">{t("errorPage.title")}</h1>
      <p className="max-w-md text-sm text-muted-foreground">{t("errorPage.desc")}</p>
      {error.digest && <p className="text-xs text-muted-foreground">ID: {error.digest}</p>}
      <div className="flex gap-2">
        <Button onClick={reset}>{t("errorPage.retry")}</Button>
        <Button variant="outline" asChild>
          <Link href="/">{t("errorPage.home")}</Link>
        </Button>
      </div>
    </div>
  );
}
