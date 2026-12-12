import cluster from "node:cluster";
import os from "node:os";
import http from "node:http";
import type { Server } from "node:http";
import { setupMaster, setupWorker } from "@socket.io/sticky";
import App from "./src/app.js";
import { connectDB, disconnectDB } from "./src/config/db.js";
import { env } from "./src/config/env.js";
import { initSocket } from "./src/sockets/socket.js";
import { createRedisRateLimitStoreFactory, disconnectRedisClients } from "./src/config/redis.js";
import { disconnectQueryCache, warmQueryCache } from "./src/config/queryCache.js";
import { startSlaSweep } from "./src/jobs/slaSweep.job.js";
import { startTicketAutoClose } from "./src/jobs/ticketAutoClose.job.js";
import { startTaskAutoClose } from "./src/jobs/taskAutoClose.job.js";
import { backfillEmployeeIds } from "./src/modules/users/employeeId.js";
import { startChecklistInstanceGenerator } from "./src/jobs/checklistInstanceGenerator.job.js";
import { startChecklistOverdueNotifier } from "./src/jobs/checklistOverdueNotifier.job.js";
import { startChecklistAlarms } from "./src/jobs/checklistAlarm.job.js";
import { startChecklistDraftReminder, startChecklistApprovalReminder } from "./src/jobs/checklistDraftReminder.job.js";
import { startChecklistAutoSubmit } from "./src/jobs/checklistAutoSubmit.job.js";
import { startLeaveReminders } from "./src/jobs/leaveReminder.job.js";
import { startTaskDeadlineReminder } from "./src/jobs/taskDeadlineReminder.job.js";
import { startDueReminders } from "./src/jobs/dueReminders.job.js";
import { startTaskSeriesGenerator } from "./src/jobs/taskSeriesGenerator.job.js";
import { startAuditRetention } from "./src/jobs/auditRetention.job.js";
import { startDataBackup } from "./src/jobs/dataBackup.job.js";
import { runOneTimeLongRunCleanup } from "./src/jobs/oneTimeLongRunCleanup.js";
import { startRiskWatch } from "./src/jobs/riskWatch.job.js";
import { startRequestStatsFlush } from "./src/modules/health/requestStats.js";
import { startAuthTokenPurge } from "./src/jobs/authTokenPurge.job.js";
import { startScoreDataCheck } from "./src/jobs/scoreDataCheck.job.js";
import { startImageVariantCleanup } from "./src/jobs/imageVariantCleanup.job.js";
import { presenceService } from "./src/modules/presence/presence.service.js";
import { startNotificationRetention } from "./src/jobs/notificationRetention.job.js";
import { startOverdueSnapshot } from "./src/jobs/overdueSnapshot.job.js";
import { startNotificationDigest } from "./src/jobs/notificationDigest.job.js";
import { startInboundMessageRetention } from "./src/jobs/inboundMessageRetention.job.js";
import { startPendingConversationRetention } from "./src/jobs/pendingConversationRetention.job.js";
import { settingsService } from "./src/modules/settings/settings.service.js";
import { beginDraining } from "./src/config/lifecycle.js";
import type { Server as SocketServer } from "socket.io";

class ServerBootstrap {
  private appInstance!: App;
  private httpServer?: Server;
  private io?: SocketServer;
  private closing = false;

  public async start(): Promise<void> {
    await connectDB();
    await settingsService.init()
    warmQueryCache();

    const rateLimitStoreFactory = workerCount > 1 ? await createRedisRateLimitStoreFactory() : undefined;
    this.appInstance = new App(rateLimitStoreFactory);

    this.httpServer = http.createServer(this.appInstance.app);
    this.httpServer.requestTimeout = 600_000;
    // keepAliveTimeout sits above nginx's upstream keepalive so the proxy, not the app, closes
    // idle sockets. headersTimeout must stay above it, or a connection can be torn down while a
    // request on it is still arriving, which shows up as sporadic resets under keep-alive load.
    this.httpServer.keepAliveTimeout = 65_000;
    this.httpServer.headersTimeout = 70_000;
    const io = await initSocket(this.httpServer, workerCount > 1);
    this.io = io;

    startRequestStatsFlush();

    const isCronOwner = !cluster.isWorker || process.env.CRON_OWNER === "1";
    if (isCronOwner) {
      startSlaSweep();
      startTicketAutoClose();
      startTaskAutoClose();
      backfillEmployeeIds().catch((err) => console.error("Employee ID backfill failed:", err));
      startChecklistInstanceGenerator();
      startChecklistOverdueNotifier();
      startChecklistAlarms();
      startChecklistDraftReminder();
      startChecklistApprovalReminder();
      startChecklistAutoSubmit();
      startTaskDeadlineReminder();
      startDueReminders();
      startLeaveReminders();
      startTaskSeriesGenerator();
      startAuditRetention();
      startDataBackup();
      startRiskWatch();
      startAuthTokenPurge();
      startScoreDataCheck();
      startImageVariantCleanup();
      void presenceService.clearStale();
      startNotificationRetention();
      startOverdueSnapshot();
      startNotificationDigest();
      startInboundMessageRetention();
      startPendingConversationRetention();
      setTimeout(() => {
        runOneTimeLongRunCleanup().catch((err) => console.error("One-time long-run cleanup failed:", err));
      }, 90_000).unref();
    }

    if (cluster.isWorker) {
      setupWorker(io);
      console.log(`Server ready (worker ${cluster.worker?.id})`);
    } else {
      this.httpServer.listen(env.PORT, () => {
        console.log(`Server listening on http://localhost:${env.PORT} (single process)`);
      });
    }

    process.on("SIGINT", () => this.shutdown());
    process.on("SIGTERM", () => this.shutdown());
  }

  private shutdown(): void {
    if (this.closing) return;
    this.closing = true;
    beginDraining();
    console.log("Shutting down server...");

    setTimeout(() => process.exit(1), 20_000).unref();

    const release = async () => {
      try {
        await disconnectDB();
        await Promise.all([disconnectRedisClients(), disconnectQueryCache()]);
        console.log("Database and Redis disconnected.");
      } catch (error) {
        console.error("Error while disconnecting:", error);
      } finally {
        process.exit(0);
      }
    };

    this.httpServer?.closeIdleConnections();
    if (this.io) void this.io.close(() => void release());
    else if (this.httpServer) this.httpServer.close(() => void release());
    else void release();
  }
}

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("Uncaught exception:", err);
  process.exit(1);
});

const bootstrap = () => {
  new ServerBootstrap()
    .start()
    .catch((err) => {
      console.error("Failed to start server:", err);
      process.exit(1);
    });
};

const forkWorkerPool = (workerCount: number) => {
  console.log(`Primary ${process.pid} forking ${workerCount} workers...`);

  const httpServer = http.createServer();
  setupMaster(httpServer, { loadBalancingMethod: "round-robin" });
  cluster.setupPrimary({ serialization: "advanced" });
  httpServer.listen(env.PORT, () => {
    console.log(`Sticky primary listening on http://localhost:${env.PORT}`);
  });

  let cronWorkerId: number | null = null;
  let draining = false;
  let recentExits: number[] = [];
  const forkWorker = () => {
    const takesCron = cronWorkerId === null;
    const worker = cluster.fork(takesCron ? { CRON_OWNER: "1" } : { CRON_OWNER: "0" });
    if (takesCron) cronWorkerId = worker.id;
  };

  for (let i = 0; i < workerCount; i++) forkWorker();

  const drain = () => {
    if (draining) return;
    draining = true;
    console.log("Primary draining: asking workers to finish and exit.");
    httpServer.close();
    for (const worker of Object.values(cluster.workers ?? {})) worker?.process.kill("SIGTERM");
    setTimeout(() => process.exit(1), 25_000).unref();
  };
  process.on("SIGTERM", drain);
  process.on("SIGINT", drain);

  cluster.on("exit", (worker, code, signal) => {
    if (worker.id === cronWorkerId) cronWorkerId = null;
    if (draining) {
      if (Object.keys(cluster.workers ?? {}).length === 0) process.exit(0);
      return;
    }
    const now = Date.now();
    recentExits = [...recentExits.filter((at) => now - at < 60_000), now];
    const delayMs = Math.min(30_000, 1_000 * 2 ** Math.min(recentExits.length - 1, 5));
    console.error(`Worker ${worker.id} died (code ${code}, signal ${signal}). Forking a replacement in ${delayMs}ms.`);
    setTimeout(forkWorker, delayMs);
  });
};

const workerCount = env.NODE_ENV === "production" ? (env.CLUSTER_WORKERS ?? os.cpus().length) : (env.CLUSTER_WORKERS ?? 1);
const isPrimaryOrchestrator = workerCount > 1 && cluster.isPrimary;

const CLUSTER_ROLE_ACTIONS = new Map<boolean, () => void>([
  [true, () => forkWorkerPool(workerCount)],
  [false, bootstrap],
]);

CLUSTER_ROLE_ACTIONS.get(isPrimaryOrchestrator)!();
