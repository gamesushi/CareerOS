import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getT } from "@/lib/i18n/server";

export default async function NotFound() {
  const t = await getT();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-xl font-semibold">{t("notFound.title")}</h1>
      <p className="max-w-md text-sm text-muted-foreground">{t("notFound.desc")}</p>
      <Button asChild>
        <Link href="/dashboard">{t("notFound.back")}</Link>
      </Button>
    </div>
  );
}
