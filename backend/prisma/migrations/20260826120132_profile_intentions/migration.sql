-- CreateEnum
CREATE TYPE "Intention" AS ENUM ('RELATIONSHIP', 'CASUAL', 'INTERCULTURAL', 'NEW_EXPERIENCES');

-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "intentions" "Intention"[];
