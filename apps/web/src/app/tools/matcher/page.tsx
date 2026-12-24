import type { Metadata } from "next";
import { MatcherClient } from "./matcher-client";

export const metadata: Metadata = {
  title: "Resume ↔ Job post match check · uCareerOS",
  description:
    "Paste your resume and a job post to see your match and missing keywords instantly. Free, no sign-up, nothing uploaded.",
};

export default function MatcherPage() {
  return <MatcherClient />;
}
