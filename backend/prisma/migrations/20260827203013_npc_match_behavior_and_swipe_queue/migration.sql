-- CreateEnum
CREATE TYPE "NpcMatchBehavior" AS ENUM ('FEATURED_MATCH', 'DECORATIVE_REJECT');

-- CreateEnum
CREATE TYPE "NpcSwipeQueueAction" AS ENUM ('LIKE', 'PASS');

-- CreateEnum
CREATE TYPE "NpcSwipeQueueStatus" AS ENUM ('PENDING', 'CLAIMED');

-- AlterTable
ALTER TABLE "NpcProfile" ADD COLUMN     "matchBehavior" "NpcMatchBehavior" NOT NULL DEFAULT 'DECORATIVE_REJECT';

-- CreateTable
CREATE TABLE "NpcSwipeQueue" (
    "id" TEXT NOT NULL,
    "npcUserId" TEXT NOT NULL,
    "realUserId" TEXT NOT NULL,
    "action" "NpcSwipeQueueAction" NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "status" "NpcSwipeQueueStatus" NOT NULL DEFAULT 'PENDING',
    "claimedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NpcSwipeQueue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NpcSwipeQueue_status_dueAt_idx" ON "NpcSwipeQueue"("status", "dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "NpcSwipeQueue_npcUserId_realUserId_key" ON "NpcSwipeQueue"("npcUserId", "realUserId");

-- AddForeignKey
ALTER TABLE "NpcSwipeQueue" ADD CONSTRAINT "NpcSwipeQueue_npcUserId_fkey" FOREIGN KEY ("npcUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NpcSwipeQueue" ADD CONSTRAINT "NpcSwipeQueue_realUserId_fkey" FOREIGN KEY ("realUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
