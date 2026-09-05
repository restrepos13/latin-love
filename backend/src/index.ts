import http from "http";
import { env } from "./config/env";
import { createApp } from "./app";
import { initSocket } from "./realtime/socket";
import { prisma } from "./lib/prisma";
import { registerProcessErrorHandlers } from "./lib/processErrorHandlers";
import { startCampaignSender, stopCampaignSender } from "./lib/campaignSender";
import { startNpcSwipeScheduler, stopNpcSwipeScheduler } from "./lib/npcSwipeScheduler";
import { startNpcReplyScheduler, stopNpcReplyScheduler } from "./lib/npcReplyScheduler";
import { startNpcHandoffScheduler, stopNpcHandoffScheduler } from "./lib/npcHandoffScheduler";
import { startEngagementNudges, stopEngagementNudges } from "./lib/engagementNudges";
import { startAccountDeletionScheduler, stopAccountDeletionScheduler } from "./lib/accountDeletionScheduler";
import { startIncompleteSignupNudge, stopIncompleteSignupNudge } from "./lib/incompleteSignupNudge";

registerProcessErrorHandlers();

const app = createApp();
const server = http.createServer(app);
const io = initSocket(server);
startCampaignSender();
startNpcSwipeScheduler();
startNpcReplyScheduler(io);
startNpcHandoffScheduler();
startEngagementNudges();
startAccountDeletionScheduler();
startIncompleteSignupNudge();

server.listen(env.PORT, () => {
  console.log(`latinlove backend listening on port ${env.PORT}`);
});

function shutdown(signal: string) {
  console.log(`${signal} received, shutting down gracefully...`);
  stopCampaignSender();
  stopNpcSwipeScheduler();
  stopNpcReplyScheduler();
  stopNpcHandoffScheduler();
  stopEngagementNudges();
  stopAccountDeletionScheduler();
  stopIncompleteSignupNudge();

  const forceExitTimer = setTimeout(() => {
    console.error("Graceful shutdown timed out, forcing exit");
    process.exit(1);
  }, 10_000);

  server.close(async () => {
    await prisma.$disconnect();
    clearTimeout(forceExitTimer);
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
