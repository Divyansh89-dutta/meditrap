import type { Server } from "node:http";
import { initSentry } from "./config/sentry.js";
import { connectRedis, disconnectRedis } from "./config/redis.js";
import { connectDB, disconnectDB, ensureIndexes } from "./config/db.js";
import { env, isProd } from "./config/env.js";
import { startDraining } from "./utils/lifecycle.js";
import { ensureRateLimitIndex } from "./utils/rateLimitCleanup.js";
import { createApp } from "./app.js";
import { backfillMedicineSearch } from "./services/medicineSearch.js";
import { checkPushReceipts } from "./services/pushService.js";
import { closeWebSocket, initWebSocket } from "./services/wsManager.js";

let server: Server | undefined;
let closing = false;

async function shutdown(reason: string, code = 0) {
  if (closing) return;
  closing = true;
  console.log(`[server] shutting down (${reason})`);
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  try {
    startDraining(); // responses still in flight now carry "Connection: close"
    closeWebSocket();
    if (server) {
      const s = server;
      const open = await new Promise<number>((res) => s.getConnections((_e, n) => res(n)));
      console.log(`[server] ${open} connection(s) open at shutdown`);
      const closed = new Promise<void>((res) => s.close(() => res())); // stops accepting; resolves when every connection has ended
      s.closeIdleConnections(); // idle keep-alive sockets would otherwise hold close() open for up to 65 s
      setTimeout(() => s.closeAllConnections(), 8_000).unref(); // anything still running after 8 s is cut, just before the 10 s hard stop
      await closed;
    }
    await disconnectRedis();
    await disconnectDB();
  } finally {
    process.exit(code);
  }
}

async function main() {
  initSentry();
  await connectDB();
  await connectRedis(); // optional shared cache; never blocks start-up
  await ensureIndexes();
  await backfillMedicineSearch();
  if (isProd) await ensureRateLimitIndex(); // only prod uses the Mongo store
  server = createApp().listen(env.PORT, () => console.log(`[server] listening on :${env.PORT} (${env.NODE_ENV})`));
  initWebSocket(server);
  // Prune push tokens of uninstalled apps (Expo reports them in receipts ~15 min after sending).
  setInterval(() => void checkPushReceipts().catch((e) => console.error("[push] receipt job failed:", e)), 30 * 60_000).unref();
  server.keepAliveTimeout = 65_000; // above Render's 60s proxy idle timeout
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("unhandledRejection", (e) => {
  console.error("[server] unhandledRejection:", e);
  void shutdown("unhandledRejection", 1);
});
process.on("uncaughtException", (e) => {
  console.error("[server] uncaughtException:", e);
  void shutdown("uncaughtException", 1);
});

main().catch((e) => {
  console.error("[server] failed to start:", e);
  process.exit(1);
});
