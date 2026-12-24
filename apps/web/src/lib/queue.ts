import { Queue, QueueEvents } from "bullmq";

// web 侧只入队，处理器在 apps/worker（docs/design/00 ADR-002）

const redisUrl = new URL(process.env.REDIS_URL ?? "redis://localhost:6380");

const globalForQueue = globalThis as unknown as {
  aiQueue?: Queue;
  watchQueue?: Queue;
};

const conn = {
  connection: {
    host: redisUrl.hostname,
    port: Number(redisUrl.port || 6379),
    maxRetriesPerRequest: null,
  },
};

export const aiQueue = globalForQueue.aiQueue ?? new Queue("ai", conn);
export const watchQueue = globalForQueue.watchQueue ?? new Queue("watch", conn);

if (process.env.NODE_ENV !== "production") {
  globalForQueue.aiQueue = aiQueue;
  globalForQueue.watchQueue = watchQueue;
}

/**
 * 阻塞等待某条 ai 队列任务完成并取回其返回值（worker 在独立进程/BullMQ 消费）。
 * 用于 import-url 等需要「同步」拿到 worker 处理结果的接口（如 Workday 无头抓取）。
 * 超时或任务失败时 reject（调用方据此转成友好错误）。
 */
export async function awaitJobResult(jobId: string, timeoutMs = 75_000): Promise<unknown> {
  const qe = new QueueEvents("ai", conn);
  await qe.waitUntilReady();
  try {
    const job = await aiQueue.getJob(jobId);
    if (!job) throw new Error("job_not_found");
    const resultP = job.waitUntilFinished(qe);
    const timeoutP = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("job_timeout")), timeoutMs),
    );
    try {
      return await Promise.race([resultP, timeoutP]);
    } catch (e) {
      // 调用方已放弃等待：任务若还在排队就移除，避免之后在后台跑完再扣用户的额度
      if (e instanceof Error && e.message === "job_timeout") {
        const state = await job.getState().catch(() => "unknown");
        if (state === "waiting" || state === "delayed" || state === "prioritized") await job.remove().catch(() => {});
      }
      throw e;
    }
  } finally {
    await qe.close().catch(() => {});
  }
}
