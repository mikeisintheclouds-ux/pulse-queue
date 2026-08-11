/**
 * In-memory priority job queue with retries, backoff, and dead-letter.
 */

import { randomUUID } from "node:crypto";
import type {
  Job,
  JobHandler,
  JobOptions,
  JobStatus,
  QueueStats,
} from "../types.js";

function nowIso(): string {
  return new Date().toISOString();
}

function backoffDelay(attempt: number, baseMs: number): number {
  const exp = Math.min(attempt, 8);
  const raw = baseMs * Math.pow(2, exp - 1);
  const jitter = Math.floor(Math.random() * baseMs * 0.25);
  return raw + jitter;
}

export class MemoryQueue {
  private jobs = new Map<string, Job>();
  private handlers = new Map<string, JobHandler>();
  private waiting: string[] = [];
  private active = new Set<string>();
  private concurrency: number;
  private running = false;
  private tickTimer?: ReturnType<typeof setInterval>;

  constructor(options?: { concurrency?: number }) {
    this.concurrency = Math.max(1, options?.concurrency ?? 2);
  }

  register(name: string, handler: JobHandler): void {
    this.handlers.set(name, handler);
  }

  async add(name: string, options: JobOptions = {}): Promise<Job> {
    if (!this.handlers.has(name)) {
      throw new Error(`No handler registered for job "${name}"`);
    }
    const createdAt = nowIso();
    const delayMs = options.delayMs ?? 0;
    const runAt = new Date(Date.now() + delayMs).toISOString();
    const job: Job = {
      id: randomUUID(),
      name,
      status: delayMs > 0 ? "delayed" : "waiting",
      priority: options.priority ?? 0,
      attempts: 0,
      maxAttempts: options.maxAttempts ?? 3,
      backoffMs: options.backoffMs ?? 1000,
      data: options.data ?? {},
      createdAt,
      updatedAt: createdAt,
      runAt,
    };
    this.jobs.set(job.id, job);
    if (job.status === "waiting") this.enqueueWaiting(job.id);
    this.pump();
    return { ...job };
  }

  get(id: string): Job | undefined {
    const j = this.jobs.get(id);
    return j ? { ...j } : undefined;
  }

  list(status?: JobStatus): Job[] {
    const all = [...this.jobs.values()];
    const filtered = status ? all.filter((j) => j.status === status) : all;
    return filtered
      .map((j) => ({ ...j }))
      .sort((a, b) => b.priority - a.priority || a.createdAt.localeCompare(b.createdAt));
  }

  stats(): QueueStats {
    const counts: QueueStats = {
      waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0, dead: 0,
      total: this.jobs.size,
    };
    for (const j of this.jobs.values()) counts[j.status]++;
    return counts;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.tickTimer = setInterval(() => this.promoteDelayed(), 250);
    this.pump();
  }

  stop(): void {
    this.running = false;
    if (this.tickTimer) clearInterval(this.tickTimer);
  }

  private enqueueWaiting(id: string): void {
    this.waiting.push(id);
    this.waiting.sort((a, b) => {
      const ja = this.jobs.get(a)!;
      const jb = this.jobs.get(b)!;
      if (jb.priority !== ja.priority) return jb.priority - ja.priority;
      return ja.createdAt.localeCompare(jb.createdAt);
    });
  }

  private promoteDelayed(): void {
    const now = Date.now();
    for (const job of this.jobs.values()) {
      if (job.status === "delayed" && new Date(job.runAt).getTime() <= now) {
        job.status = "waiting";
        job.updatedAt = nowIso();
        this.enqueueWaiting(job.id);
      }
    }
    this.pump();
  }

  private pump(): void {
    if (!this.running) return;
    while (this.active.size < this.concurrency && this.waiting.length > 0) {
      const id = this.waiting.shift()!;
      const job = this.jobs.get(id);
      if (!job || job.status !== "waiting") continue;
      void this.runJob(job);
    }
  }

  private async runJob(job: Job): Promise<void> {
    const handler = this.handlers.get(job.name);
    if (!handler) {
      job.status = "dead";
      job.error = "Handler missing";
      job.updatedAt = nowIso();
      return;
    }
    this.active.add(job.id);
    job.status = "active";
    job.attempts += 1;
    job.updatedAt = nowIso();
    try {
      await handler(job);
      job.status = "completed";
      job.completedAt = nowIso();
      job.updatedAt = job.completedAt;
      job.error = undefined;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      job.error = message;
      job.updatedAt = nowIso();
      if (job.attempts >= job.maxAttempts) {
        job.status = "dead";
      } else {
        const delay = backoffDelay(job.attempts, job.backoffMs);
        job.status = "delayed";
        job.runAt = new Date(Date.now() + delay).toISOString();
      }
    } finally {
      this.active.delete(job.id);
      this.pump();
    }
  }
}
