"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useT } from "@/lib/i18n/provider";
import { LocaleSwitcher } from "@/components/locale-switcher";

const pending = new Map<string, Promise<{ ok: boolean; message?: string }>>();
function verifyOnce(token: string) {
  let p = pending.get(token);
  if (!p) {
    p = fetch("/api/v1/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        return res.ok ? { ok: true } : { ok: false, message: data?.error?.message as string | undefined };
      })
      .catch(() => ({ ok: false }));
    pending.set(token, p);
  }
  return p;
}

function VerifyForm() {
  const t = useT();
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") ?? "";
  // 无 token 的错误态从初始 state 决定，避免在 effect 里同步 setState（React 反模式）。
  const [status, setStatus] = useState<"loading" | "success" | "error">(token ? "loading" : "error");
  const [error, setError] = useState(token ? "" : t("verify.invalid"));

  useEffect(() => {
    if (!token) return;
    let active = true;
    // 同一个 token 只请求一次：token 用过即删除，第二次请求必然返回“无效”，
    // 旧实现在 StrictMode 双跑或切换语言时会重发，导致验证成功后却显示“链接无效”。
    verifyOnce(token).then((r) => {
      if (!active) return;
      setStatus(r.ok ? "success" : "error");
      if (!r.ok) setError(r.message ?? "");
    });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1.5">
            <CardTitle className="text-2xl">{t("verify.title")}</CardTitle>
            <CardDescription>{t("verify.description")}</CardDescription>
          </div>
          <LocaleSwitcher className="w-auto shrink-0" />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {status === "loading" && (
          <p className="text-sm text-muted-foreground">{t("verify.description")}</p>
        )}
        {status === "success" && (
          <>
            <p className="text-sm text-muted-foreground">{t("verify.success")}</p>
            <Button
              className="w-full"
              onClick={() => router.push("/dashboard")}
            >
              {t("verify.continue")}
            </Button>
          </>
        )}
        {status === "error" && (
          <>
            <p className="text-sm text-destructive">{error || t("verify.invalid")}</p>
            <Button asChild className="w-full">
              <Link href="/login">{t("verify.goLogin")}</Link>
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function VerifyEmailPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <Suspense
        fallback={
          <Card className="w-full max-w-sm">
            <CardContent className="p-6 text-sm text-muted-foreground">…</CardContent>
          </Card>
        }
      >
        <VerifyForm />
      </Suspense>
    </main>
  );
}
