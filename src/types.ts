export type JobStatus =
  | "waiting"
  | "active"
  | "completed"
  | "failed"
  | "delayed"
  | "dead";

export interface JobOptions {
  priority?: number;
  maxAttempts?: number;
  backoffMs?: number;
  delayMs?: number;
  data?: Record<string, unknown>;
}

export interface Job {
  id: string;
  name: string;
  status: JobStatus;
  priority: number;
  attempts: number;
  maxAttempts: number;
  backoffMs: number;
  data: Record<string, unknown>;
  error?: string;
  createdAt: string;
  updatedAt: string;
  runAt: string;
  completedAt?: string;
}

export type JobHandler = (job: Job) => Promise<void> | void;

export interface QueueStats {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  dead: number;
  total: number;
}
