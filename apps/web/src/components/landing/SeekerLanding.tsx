import Link from "next/link";
import { Button } from "@/components/ui/button";
import { LocaleSwitcher } from "@/components/locale-switcher";
import type { TFn } from "./types";

// 求职者落地页（B 端暂停期间的默认首页）。
// 主张：先给结果——贴简历和 JD，立刻看到匹配度和缺口；注册后一键生成不编造的定制简历。
// 目标用户：在中国 / 日本 / 美国之间找工作的跨境求职者。

const BLUE = "#2563EB";

function SeekerNav({ t }: { t: TFn }) {
  return (
    <header className="sticky top-0 z-50 border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link href="/" aria-label="uCareerOS" className="flex items-center">
          <img src="/logo.png" alt="uCareerOS" className="h-8 w-auto" />
        </Link>
        <nav className="hidden items-center gap-7 text-sm font-medium text-muted-foreground md:flex">
          <a href="#how" className="hover:text-foreground">{t("seeker.navHow")}</a>
          <a href="#features" className="hover:text-foreground">{t("seeker.navFeatures")}</a>
          <Link href="/tools" className="hover:text-foreground">{t("seeker.navTools")}</Link>
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <LocaleSwitcher className="h-9 w-auto" />
          <Link href="/login" className="text-sm font-semibold" style={{ color: BLUE }}>
            {t("seeker.signin")}
          </Link>
          <Button asChild size="sm" className="hidden sm:inline-flex" style={{ backgroundColor: BLUE }}>
            <Link href="/register">{t("seeker.signup")}</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

/** 主视觉：一张“匹配结果”示意卡，让用户一眼看到会得到什么。 */
function ResultMock({ t }: { t: TFn }) {
  return (
    <div aria-hidden className="mx-auto w-full max-w-sm rounded-2xl bg-white p-5 text-slate-800 shadow-2xl">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">{t("seeker.mockTitle")}</p>
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">82%</span>
      </div>
      <p className="mt-1 text-xs text-slate-500">{t("seeker.mockJob")}</p>
      <div className="mt-4 space-y-2">
        <p className="text-xs font-medium text-slate-500">{t("seeker.mockMatched")}</p>
        <div className="flex flex-wrap gap-1.5">
          {["TypeScript", "React", "AWS", "日本語 N1"].map((k) => (
            <span key={k} className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-xs text-emerald-700">{k}</span>
          ))}
        </div>
        <p className="pt-1 text-xs font-medium text-slate-500">{t("seeker.mockMissing")}</p>
        <div className="flex flex-wrap gap-1.5">
          {["Kubernetes", "GraphQL"].map((k) => (
            <span key={k} className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-xs text-rose-700">{k}</span>
          ))}
        </div>
      </div>
      <div className="mt-4 rounded-lg border border-dashed p-3">
        <p className="text-xs font-semibold">{t("seeker.mockResume")}</p>
        <p className="mt-1 text-[11px] text-slate-500">{t("seeker.mockResumeDesc")}</p>
        <div className="mt-2 flex gap-1.5">
          {["中文", "English", "職務経歴書"].map((k) => (
            <span key={k} className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">{k}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SeekerLanding({ t }: { t: TFn }) {
  const steps = [
    { n: "1", title: t("seeker.step1Title"), desc: t("seeker.step1Desc") },
    { n: "2", title: t("seeker.step2Title"), desc: t("seeker.step2Desc") },
    { n: "3", title: t("seeker.step3Title"), desc: t("seeker.step3Desc") },
  ];
  const features = [
    { title: t("seeker.feat1Title"), desc: t("seeker.feat1Desc") },
    { title: t("seeker.feat2Title"), desc: t("seeker.feat2Desc") },
    { title: t("seeker.feat3Title"), desc: t("seeker.feat3Desc") },
    { title: t("seeker.feat4Title"), desc: t("seeker.feat4Desc") },
  ];
  const faqs = [1, 2, 3, 4].map((i) => ({ q: t(`seeker.faq${i}Q`), a: t(`seeker.faq${i}A`) }));

  return (
    <div className="flex min-h-full flex-col">
      <SeekerNav t={t} />
      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden text-white" style={{ backgroundColor: BLUE }}>
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(900px_400px_at_80%_-10%,rgba(255,255,255,0.18),transparent_60%)]" />
          <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:py-20">
            <div>
              <span className="inline-flex rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-semibold">
                {t("seeker.eyebrow")}
              </span>
              <h1 className="mt-5 text-balance text-4xl font-extrabold leading-[1.15] tracking-tight sm:text-5xl">
                {t("seeker.heroTitle")}
              </h1>
              <p className="mt-4 max-w-xl text-[18px] leading-relaxed text-white/90">{t("seeker.heroDesc")}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button asChild size="lg" className="bg-white hover:bg-white/90" style={{ color: "#1d4ed8" }}>
                  <Link href="/tools/matcher">{t("seeker.heroPrimary")} →</Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="border-white/40 bg-white/10 text-white hover:bg-white/20">
                  <Link href="/register">{t("seeker.heroSecondary")}</Link>
                </Button>
              </div>
              <p className="mt-4 text-sm text-white/80">{t("seeker.heroNote")}</p>
            </div>
            <ResultMock t={t} />
          </div>
        </section>

        {/* 三步 */}
        <section id="how" className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-center text-2xl font-extrabold sm:text-3xl">{t("seeker.howTitle")}</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {steps.map((s) => (
              <div key={s.n} className="rounded-2xl border bg-card p-6">
                <span className="grid size-9 place-items-center rounded-full text-sm font-bold text-white" style={{ backgroundColor: BLUE }}>
                  {s.n}
                </span>
                <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 跨境求职的差异点 */}
        <section id="features" className="bg-muted/40">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <h2 className="text-center text-2xl font-extrabold sm:text-3xl">{t("seeker.featTitle")}</h2>
            <div className="mt-10 grid gap-6 sm:grid-cols-2">
              {features.map((f) => (
                <div key={f.title} className="rounded-2xl border bg-card p-6">
                  <h3 className="text-lg font-bold">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl px-4 py-16">
          <h2 className="text-center text-2xl font-extrabold sm:text-3xl">{t("seeker.faqTitle")}</h2>
          <div className="mt-8 divide-y rounded-2xl border bg-card">
            {faqs.map((f) => (
              <details key={f.q} className="group p-5">
                <summary className="cursor-pointer list-none font-semibold">{f.q}</summary>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-6xl px-4 pb-20">
          <div className="rounded-3xl px-8 py-12 text-center text-white" style={{ backgroundColor: BLUE }}>
            <h2 className="text-2xl font-extrabold sm:text-3xl">{t("seeker.ctaTitle")}</h2>
            <p className="mx-auto mt-3 max-w-xl text-white/90">{t("seeker.ctaDesc")}</p>
            <Button asChild size="lg" className="mt-6 bg-white hover:bg-white/90" style={{ color: "#1d4ed8" }}>
              <Link href="/tools/matcher">{t("seeker.heroPrimary")} →</Link>
            </Button>
          </div>
        </section>
      </main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted-foreground">
          <span>© uCareerOS</span>
          <div className="flex gap-4">
            <Link href="/tools" className="hover:text-foreground">{t("seeker.navTools")}</Link>
            <Link href="/terms" className="hover:text-foreground">{t("seeker.terms")}</Link>
            <Link href="/privacy" className="hover:text-foreground">{t("seeker.privacy")}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
