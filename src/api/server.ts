import Fastify from "fastify";
import { MemoryQueue } from "../queue/memory-queue.js";

const PORT = Number(process.env.PORT ?? 3090);
const queue = new MemoryQueue({ concurrency: Number(process.env.CONCURRENCY ?? 3) });

queue.register("ping", async (job) => {
  await new Promise((r) => setTimeout(r, 50));
  if (job.data.fail) throw new Error(String(job.data.fail));
});

queue.register("work", async (job) => {
  const ms = Number(job.data.ms ?? 200);
  await new Promise((r) => setTimeout(r, ms));
});

queue.start();

const app = Fastify({ logger: true });

app.get("/health", async () => ({
  status: "ok",
  service: "pulse-queue",
  stats: queue.stats(),
}));

app.get("/stats", async () => queue.stats());

app.get("/jobs", async (req) => {
  const status = (req.query as { status?: string }).status as any;
  return { jobs: queue.list(status) };
});

app.get<{ Params: { id: string } }>("/jobs/:id", async (req, reply) => {
  const job = queue.get(req.params.id);
  if (!job) return reply.code(404).send({ error: "Job not found" });
  return { job };
});

app.post("/jobs", async (req, reply) => {
  const body = req.body as {
    name?: string;
    priority?: number;
    maxAttempts?: number;
    backoffMs?: number;
    delayMs?: number;
    data?: Record<string, unknown>;
  };
  if (!body?.name) return reply.code(400).send({ error: "name is required" });
  try {
    const job = await queue.add(body.name, {
      priority: body.priority,
      maxAttempts: body.maxAttempts,
      backoffMs: body.backoffMs,
      delayMs: body.delayMs,
      data: body.data,
    });
    return reply.code(201).send({ job });
  } catch (err) {
    return reply.code(400).send({ error: err instanceof Error ? err.message : String(err) });
  }
});

await app.listen({ port: PORT, host: "0.0.0.0" });
console.log(`pulse-queue API on :${PORT}`);
