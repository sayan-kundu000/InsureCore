import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { logStructured } from "../src/server/logger";

const REDIS_URL = process.env.REDIS_URL;

export async function startDocumentAndNotificationWorker() {
  if (!REDIS_URL) {
    logStructured("info", "worker_fallback_mode", {
      reason: "REDIS_URL not configured; using synchronous idempotent job runner"
    });
    return null;
  }

  const connection = new IORedis(REDIS_URL, { maxRetriesPerRequest: null });
  const queue = new Queue("insurecore-jobs", { connection });

  const worker = new Worker(
    "insurecore-jobs",
    async (job) => {
      logStructured("info", "processing_job", { jobId: job.id, name: job.name, data: job.data });
      return { processedAt: new Date().toISOString(), jobId: job.id };
    },
    { connection, concurrency: 4 }
  );

  worker.on("failed", (job, err) => {
    logStructured("error", "job_failed", { jobId: job?.id, error: err.message });
  });

  process.on("SIGTERM", async () => {
    await worker.close();
    await queue.close();
    await connection.quit();
  });

  return { queue, worker };
}

if (require.main === module) {
  startDocumentAndNotificationWorker().catch((err) => {
    console.error("Worker error:", err);
    process.exit(1);
  });
}
