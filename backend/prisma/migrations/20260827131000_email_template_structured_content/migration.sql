-- AlterTable
ALTER TABLE "EmailTemplate" DROP COLUMN "bodyHtml",
ADD COLUMN     "bodyParagraphs" TEXT[],
ADD COLUMN     "ctaLabel" TEXT,
ADD COLUMN     "ctaUrl" TEXT,
ADD COLUMN     "heading" TEXT NOT NULL;
