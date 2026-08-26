/*
  Warnings:

  - Added the required column `updatedAt` to the `NpcProfile` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "NpcProfile" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "archetype" TEXT,
ADD COLUMN     "backstory" TEXT,
ADD COLUMN     "motivation" TEXT,
ADD COLUMN     "personality" TEXT,
ADD COLUMN     "secrets" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
