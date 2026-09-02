-- AlterTable
ALTER TABLE "NpcHandoff" ADD COLUMN "externalId" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "NpcHandoff_externalId_key" ON "NpcHandoff"("externalId");
