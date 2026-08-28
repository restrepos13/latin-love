-- CreateEnum
CREATE TYPE "EventCategory" AS ENUM ('SOLTEROS', 'DIVORCIADOS', 'AMISTAD', 'NEGOCIOS');

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "capacity" INTEGER,
ADD COLUMN     "category" "EventCategory",
ADD COLUMN     "country" TEXT;
