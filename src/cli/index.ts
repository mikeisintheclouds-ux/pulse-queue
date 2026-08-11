#!/usr/bin/env node
import { Command } from "commander";
import { MemoryQueue } from "../queue/memory-queue.js";

const program = new Command();
program.name("pulse-queue").description("Job queue CLI").version("1.0.0");

program
  .command("stats-sim")
  .description("Enqueue sample jobs and print stats")
  .action(async () => {
    const q = new MemoryQueue({ concurrency: 2 });
    q.register("task", async (job) => {
      if (job.data.fail) throw new Error("boom");
      await new Promise((r) => setTimeout(r, 50));
    });
    q.start();
    await q.add("task", { priority: 5, data: { n: 1 } });
    await q.add("task", { data: { fail: true }, maxAttempts: 2, backoffMs: 100 });
    await new Promise((r) => setTimeout(r, 800));
    console.log(JSON.stringify(q.stats(), null, 2));
    console.log("dead:", q.list("dead").map((j) => j.id));
    q.stop();
  });

program.parse();
