-- CreateEnum
CREATE TYPE "AccountClaimStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "marketingOptOutAt" TIMESTAMP(3),
ADD COLUMN     "pendingDeletionAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "AccountClaim" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" "AccountClaimStatus" NOT NULL DEFAULT 'PENDING',
    "userId" TEXT,
    "rejectionReason" TEXT,
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountClaim_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AccountClaim_status_idx" ON "AccountClaim"("status");

-- CreateIndex
CREATE INDEX "AccountClaim_email_idx" ON "AccountClaim"("email");
