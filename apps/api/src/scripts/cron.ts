/**
 * Entry point for Render cron jobs (see render.yaml).  Usage: node dist/scripts/cron.js <task>
 * Tasks: remind-subscriptions, cleanup.  Locally: npm run cron -- <task>
 * Connects to the database, runs the task, disconnects, exits. Does not start the HTTP server or WebSockets.
 */
import { connectDB, disconnectDB } from "../config/db.js";
import { initSentry } from "../config/sentry.js";
import { runCleanup } from "../services/cleanupService.js";
import { remindExpiringSubscriptions } from "../services/subscriptionReminder.js";

const TASKS = {
  "remind-subscriptions": async () => { const r = await remindExpiringSubscriptions(); return `${r.reminded} reminded, ${r.skipped} skipped`; },
  cleanup: async () => { const r = await runCleanup(); return `${r.refreshTokens} refresh tokens, ${r.pushTickets} push tickets, ${r.rateLimits} rate-limit rows`; },
} as const;

async function main(): Promise<number> {
  const task = process.argv[2] as keyof typeof TASKS | undefined;
  if (!task || !(task in TASKS)) {
    console.error(`[cron] unknown task "${task ?? ""}". Available: ${Object.keys(TASKS).join(", ")}`);
    return 1;
  }
  const started = Date.now();
  initSentry();
  await connectDB();
  try {
    console.log(`[cron] ${task} done: ${await TASKS[task]()} (${Date.now() - started} ms)`);
    return 0;
  } finally {
    await disconnectDB();
  }
}

main().then(
  (code) => process.exit(code),
  (e: unknown) => { console.error("[cron] failed:", e); process.exit(1); },
);
