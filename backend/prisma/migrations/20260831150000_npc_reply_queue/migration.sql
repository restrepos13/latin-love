-- CreateEnum
CREATE TYPE "NpcReplyKind" AS ENUM ('REPLY', 'OPENER');

-- Cola durable de respuestas del personaje. El unique sobre matchId es a la vez
-- la garantía de durabilidad y el debounce: varios mensajes seguidos actualizan
-- la misma fila en vez de encolar generaciones que se pisan.
CREATE TABLE "NpcReplyQueue" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "npcUserId" TEXT NOT NULL,
    "realUserId" TEXT NOT NULL,
    "kind" "NpcReplyKind" NOT NULL DEFAULT 'REPLY',
    "dueAt" TIMESTAMPTZ NOT NULL,
    "status" "NpcSwipeQueueStatus" NOT NULL DEFAULT 'PENDING',
    "claimedAt" TIMESTAMPTZ,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NpcReplyQueue_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "NpcReplyQueue_matchId_key" ON "NpcReplyQueue"("matchId");

CREATE INDEX "NpcReplyQueue_status_dueAt_idx" ON "NpcReplyQueue"("status", "dueAt");

ALTER TABLE "NpcReplyQueue" ADD CONSTRAINT "NpcReplyQueue_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "NpcReplyQueue" ADD CONSTRAINT "NpcReplyQueue_npcUserId_fkey" FOREIGN KEY ("npcUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "NpcReplyQueue" ADD CONSTRAINT "NpcReplyQueue_realUserId_fkey" FOREIGN KEY ("realUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
