-- AlterEnum
ALTER TYPE "Gender" ADD VALUE 'TRANS';

-- CreateEnum
CREATE TYPE "Orientation" AS ENUM ('HETEROSEXUAL', 'HOMOSEXUAL', 'BISEXUAL', 'OTHER');

-- AlterTable
ALTER TABLE "Profile" ADD COLUMN "orientation" "Orientation";
