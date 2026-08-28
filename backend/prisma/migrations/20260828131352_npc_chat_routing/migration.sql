-- AlterTable
ALTER TABLE "AiUsageLog" ADD COLUMN     "fallback" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "latencyMs" INTEGER,
ADD COLUMN     "matchId" TEXT,
ADD COLUMN     "reason" TEXT,
ADD COLUMN     "userId" TEXT;
