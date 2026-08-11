# Pulse Queue

**TypeScript job queue** with priority, exponential backoff retries, dead-letter queue, and concurrent workers.

Built for backend interviews: reliability patterns hiring managers ask about.

## Features

| Pattern | Implementation |
|---------|----------------|
| Priority scheduling | Higher priority runs first |
| Concurrent workers | Configurable pool |
| Retries | Max attempts per job |
| Exponential backoff + jitter | Avoids thundering herd |
| Dead-letter queue | Exhausted jobs isolated |
| Delayed jobs | Initial delay + post-failure reschedule |
| Observability | Stats + list by status |

## Quick start

```bash
npm install
npm run demo
npm run server   # API :3090
```

```ts
import { MemoryQueue } from "pulse-queue";
const queue = new MemoryQueue({ concurrency: 3 });
queue.register("work", async (job) => { /* ... */ });
queue.start();
await queue.add("work", { priority: 10, maxAttempts: 5, backoffMs: 1000 });
```

## Topics

`typescript` `job-queue` `worker` `retries` `backend` `nodejs` `concurrency` `system-design`

## License

MIT © Mike O'Connor
