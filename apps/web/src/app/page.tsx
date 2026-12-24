import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { SeekerLanding } from "@/components/landing/SeekerLanding";

export const metadata: Metadata = {
  title: "uCareerOS · Tailored resumes for cross-border job seekers",
  description:
    "Paste a job post and see your match in 30 seconds. Generate Chinese, English and Japanese resumes from your real experience — nothing made up.",
};

export default async function HomePage() {
  const t = await getT();
  return <SeekerLanding t={t} />;
}
