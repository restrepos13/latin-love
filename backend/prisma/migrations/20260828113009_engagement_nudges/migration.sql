-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'PENDING_MATCH';
ALTER TYPE "NotificationType" ADD VALUE 'RECOMMENDATION';

-- AlterTable
ALTER TABLE "Match" ADD COLUMN     "firstMessageNudgeSentAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "lastRecommendationCheckAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "RecommendationSent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecommendationSent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RecommendationSent_userId_candidateId_key" ON "RecommendationSent"("userId", "candidateId");

-- AddForeignKey
ALTER TABLE "RecommendationSent" ADD CONSTRAINT "RecommendationSent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
