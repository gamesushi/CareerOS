import { redirect } from "next/navigation";
import { prisma } from "@careeros/db";
import { getSession } from "@/lib/auth";
import LoginFormWrapper from "./login-form";

export default async function LoginPage() {
  const session = await getSession();
  // 只有账号确实可用才跳走；已注销 / 不存在的账号留在登录页，避免和 (app)/layout 来回跳
  if (session?.user?.id) {
    const u = await prisma.user.findUnique({ where: { id: session.user.id }, select: { deletedAt: true } });
    if (u && !u.deletedAt) redirect("/dashboard");
  }

  // 本地密码登录（credentials）始终启用，是除 Google 之外的基线登录方式。
  const passwordEnabled = true;
  // 邮件验证码（OTP）登录：依赖邮件发送。生产需配 SMTP_HOST 才可用；开发环境恒开（回退返回 devCode）。
  const otpEnabled = process.env.NODE_ENV !== "production" || !!process.env.SMTP_HOST;
  // 是否启用 Google OAuth（需配 AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET）。
  const googleEnabled = !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
  // 开发邮箱直登仅本地开发启用（生产绝不启用，见 auth.ts 的 fail-safe 保护）。
  const devEnabled =
    process.env.AUTH_DEV_CREDENTIALS === "true" && process.env.NODE_ENV !== "production";

  return (
    <LoginFormWrapper
      passwordEnabled={passwordEnabled}
      otpEnabled={otpEnabled}
      googleEnabled={googleEnabled}
      devEnabled={devEnabled}
    />
  );
}
