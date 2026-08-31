-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "autoTranslate" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "discoverable" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "travelCity" TEXT,
ADD COLUMN     "travelCountry" TEXT,
ADD COLUMN     "travelLat" DOUBLE PRECISION,
ADD COLUMN     "travelLng" DOUBLE PRECISION;
