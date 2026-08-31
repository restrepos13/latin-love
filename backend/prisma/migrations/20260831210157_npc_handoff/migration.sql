-- CreateEnum
CREATE TYPE "NpcHandoffStatus" AS ENUM ('PENDING', 'SENDING', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "NpcHandoff" (
    "id" TEXT NOT NULL,
    "relationshipId" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "npcUserId" TEXT NOT NULL,
    "realUserId" TEXT NOT NULL,
    "status" "NpcHandoffStatus" NOT NULL DEFAULT 'PENDING',
    "payload" JSONB NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "claimedAt" TIMESTAMPTZ,
    "sentAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NpcHandoff_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NpcHandoff_relationshipId_key" ON "NpcHandoff"("relationshipId");

-- CreateIndex
CREATE INDEX "NpcHandoff_status_idx" ON "NpcHandoff"("status");

-- AddForeignKey
ALTER TABLE "NpcHandoff" ADD CONSTRAINT "NpcHandoff_relationshipId_fkey" FOREIGN KEY ("relationshipId") REFERENCES "NpcRelationship"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NpcHandoff" ADD CONSTRAINT "NpcHandoff_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NpcHandoff" ADD CONSTRAINT "NpcHandoff_npcUserId_fkey" FOREIGN KEY ("npcUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NpcHandoff" ADD CONSTRAINT "NpcHandoff_realUserId_fkey" FOREIGN KEY ("realUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
