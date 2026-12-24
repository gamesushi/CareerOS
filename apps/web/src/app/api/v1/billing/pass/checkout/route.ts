// C 端月卡 / 季卡结账：POST { plan: "month" | "quarter" } → { url }，前端跳到 Stripe 官方结账页。
import { z } from "zod";
import { prisma } from "@careeros/db";
import { handler, ok, parseBody, requireUser } from "@/lib/api";
import { createPassCheckout } from "@/lib/billing/pass";
import { getLocale } from "@/lib/i18n/server";

const schema = z.object({ plan: z.enum(["month", "quarter"]) });

export const POST = handler(async (req) => {
  const { userId } = await requireUser();
  const { plan } = await parseBody(req, schema);
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  const locale = await getLocale();
  const { url } = await createPassCheckout({ userId, email: user?.email ?? null, plan, locale });
  return ok({ url });
});
