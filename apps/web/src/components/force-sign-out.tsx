"use client";

import { useEffect } from "react";
import { signOut } from "next-auth/react";

// 会话指向的账号已注销或不存在时渲染：清掉会话 cookie 再回登录页。
// 直接 redirect("/login") 不行：登录页看到 cookie 还在，又会跳回 /dashboard，形成无限重定向。
export function ForceSignOut() {
  useEffect(() => {
    void signOut({ callbackUrl: "/login" });
  }, []);
  return null;
}
