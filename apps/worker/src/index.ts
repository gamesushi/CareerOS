import { Worker, Queue } from "bullmq";
import { type ResumeType } from "@careeros/db";
import { handleResumeParseJob } from "./jobs/resumeParse";
import { handleJdParseJob } from "./jobs/jdParse";
import { handleJobMatchJob } from "./jobs/jobMatch";
import { handleWorklogSummarizeJob } from "./jobs/worklogSummarize";
import { handleProfileGenerateJob } from "./jobs/profileGenerate";
import { handleResumeGenerateJob } from "./jobs/resumeGenerate";
import { handleResumeDeriveJob } from "./jobs/resumeDerive";
import { handleWatchPollJob } from "./jobs/watchPoll";
import { handleCostAlertJob } from "./jobs/costAlertCheck";
import { handleScoreDiscoveredJob } from "./jobs/scoreDiscovered";
import { handleFetchWorkdayJob } from "./jobs/fetchWorkdayJob";
import { handleWeeklyDigestJob } from "./jobs/weeklyDigest";
import { handleSourceHealthCheckJob } from "./jobs/sourceHealthCheck";

// AI 任务 worker：队列拓扑见 docs/design/04-ai-workflows.md §5
// 并发 2、超时由各步骤自身控制（docreader 120s、LLM 110s）
// watch 队列：岗位监测轮询（repeatable 每 5 分钟扫到期任务 + 手动触发）

const redisUrl = new URL(process.env.REDIS_URL ?? "redis://localhost:6380");
const connection = {
  host: redisUrl.hostname,
  port: Number(redisUrl.port || 6379),
  maxRetriesPerRequest: null,
};

export const AI_QUEUE = "ai";
export const WATCH_QUEUE = "watch";
export const HEALTH_QUEUE = "health";

type AiJobName = "resume_parse" | "jd_parse" | "resume_generate" | "resume_derive" | "profile_generate" | "worklog_summarize" | "job_match" | "score_discovered" | "fetch_workday_job";

const worker = new Worker(
  AI_QUEUE,
  async (job) => {
    switch (job.name as AiJobName) {
      case "resume_parse":
        return handleResumeParseJob(job.data.importId as string);
      case "jd_parse":
        return handleJdParseJob(job.data.jdId as string);
      case "job_match":
        return handleJobMatchJob(job.data.matchId as string);
      case "worklog_summarize":
        return handleWorklogSummarizeJob(job.data.workLogId as string);
      case "profile_generate":
        return handleProfileGenerateJob(job.data.userId as string);
      case "resume_generate":
        return handleResumeGenerateJob(job.data.resumeId as string);
      case "resume_derive":
        return handleResumeDeriveJob(job.data.resumeId as string, job.data.sourceResumeId as string, job.data.targetType as ResumeType);
      case "score_discovered":
        return handleScoreDiscoveredJob(job.data.userId as string);
      case "fetch_workday_job":
        return handleFetchWorkdayJob(job.data.url as string, job.data.userId as string | undefined);
      default:
        throw new Error(`unknown job: ${job.name}`);
    }
  },
  { connection, concurrency: 2 },
);

worker.on("completed", (job) => console.log(`[ai] completed ${job.name}#${job.id}`));
worker.on("failed", (job, err) => console.error(`[ai] failed ${job?.name}#${job?.id}: ${err.message}`));

const watchWorker = new Worker(
  WATCH_QUEUE,
  async (job) => {
    if (job.name === "cost_alert_check") return handleCostAlertJob();
    if (job.name === "weekly_digest") return handleWeeklyDigestJob();
    return handleWatchPollJob(job.data?.watchId as string | undefined);
  },
  { connection, concurrency: 1 },
);

watchWorker.on("completed", (job, result) => {
  const r = result as { scanned: number; found: number; created: number; updated: number; closed: number; deleted: number };
  if (r.scanned > 0)
    console.log(
      `[watch] ${job.name}#${job.id} scanned=${r.scanned} found=${r.found} created=${r.created} updated=${r.updated} closed=${r.closed} deleted=${r.deleted}`,
    );
});
watchWorker.on("failed", (job, err) => console.error(`[watch] failed ${job?.name}#${job?.id}: ${err.message}`));

// 注册 repeatable 调度（幂等：同 jobId 重复 upsert 无副作用）
const watchQueue = new Queue(WATCH_QUEUE, { connection });
void watchQueue
  .upsertJobScheduler("watch-poll-scheduler", { every: 5 * 60_000 }, { name: "watch_poll", data: {} })
  .then(() => console.log("[watch] scheduler armed (every 5min)"));

// 成本告警：每小时检查一次当日 AI 成本是否超阈值（当日只通知一次，见 runCostAlertCheck）
void watchQueue
  .upsertJobScheduler("cost-alert-scheduler", { every: 60 * 60_000 }, { name: "cost_alert_check", data: {} })
  .then(() => console.log("[alert] cost-alert scheduler armed (hourly)"));

// 来源体检：每 6 小时对每个来源取一页，写入 source_health（独立队列，慢也不会挡住监测轮询）。
const healthQueue = new Queue(HEALTH_QUEUE, { connection });
const healthWorker = new Worker(HEALTH_QUEUE, async () => handleSourceHealthCheckJob(), { connection, concurrency: 1 });
healthWorker.on("failed", (job, err) => console.error(`[health] failed ${job?.name}#${job?.id}: ${err.message}`));
void healthQueue
  .upsertJobScheduler("source-health-scheduler", { every: 6 * 60 * 60_000 }, { name: "source_health_check", data: {} })
  .then(() => console.log("[health] source-health scheduler armed (every 6h)"));

// 每周岗位提醒：每周一 01:00 UTC（北京 9 点、东京 10 点）
void watchQueue
  .upsertJobScheduler("weekly-digest-scheduler", { pattern: "0 1 * * 1" }, { name: "weekly_digest", data: {} })
  .then(() => console.log("[digest] weekly-digest scheduler armed (Mon 01:00 UTC)"));

console.log(`[worker] listening on queues "${AI_QUEUE}", "${WATCH_QUEUE}", "${HEALTH_QUEUE}" (redis ${redisUrl.host})`);
