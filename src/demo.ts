import { MemoryQueue } from "./queue/memory-queue.js";

const queue = new MemoryQueue({ concurrency: 2 });

queue.register("send-email", async (job) => {
  console.log(`[email] sending to ${job.data.to} (attempt ${job.attempts})`);
  await sleep(200);
  console.log(`[email] sent → ${job.data.to}`);
});

queue.register("flaky-task", async (job) => {
  console.log(`[flaky] attempt ${job.attempts}/${job.maxAttempts}`);
  await sleep(100);
  if (job.attempts < 3) throw new Error("transient failure");
  console.log(`[flaky] succeeded on attempt ${job.attempts}`);
});

queue.register("always-fail", async () => {
  throw new Error("permanent failure");
});

queue.start();

await queue.add("send-email", { priority: 10, data: { to: "ops@example.com" } });
await queue.add("flaky-task", { maxAttempts: 3, backoffMs: 300 });
await queue.add("always-fail", { maxAttempts: 2, backoffMs: 200 });
await queue.add("send-email", { priority: 1, data: { to: "low@example.com" } });

await sleep(2500);
console.log("\n=== STATS ===");
console.log(queue.stats());
console.log("\n=== DEAD LETTER ===");
console.log(queue.list("dead"));
console.log("\n=== COMPLETED ===");
console.log(queue.list("completed").map((j) => ({ id: j.id, name: j.name })));
queue.stop();

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
