-- Número de contacto por personaje y umbral de confianza para entregarlo.
ALTER TABLE "NpcProfile" ADD COLUMN     "contactPhone" TEXT,
ADD COLUMN     "phoneTrustThreshold" INTEGER NOT NULL DEFAULT 50;

-- Estado dinámico del personaje con UNA persona concreta.
CREATE TABLE "NpcRelationship" (
    "id" TEXT NOT NULL,
    "npcUserId" TEXT NOT NULL,
    "realUserId" TEXT NOT NULL,
    "trust" INTEGER NOT NULL DEFAULT 0,
    "interest" INTEGER NOT NULL DEFAULT 50,
    "comfort" INTEGER NOT NULL DEFAULT 50,
    "summary" TEXT,
    "keyFacts" TEXT[],
    "promises" TEXT[],
    "summarizedUpTo" TIMESTAMP(3),
    "summarizedCount" INTEGER NOT NULL DEFAULT 0,
    "lastSummaryFailed" BOOLEAN NOT NULL DEFAULT false,
    "phoneSharedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NpcRelationship_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "NpcRelationship_npcUserId_realUserId_key" ON "NpcRelationship"("npcUserId", "realUserId");

CREATE INDEX "NpcRelationship_realUserId_idx" ON "NpcRelationship"("realUserId");

ALTER TABLE "NpcRelationship" ADD CONSTRAINT "NpcRelationship_npcUserId_fkey" FOREIGN KEY ("npcUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "NpcRelationship" ADD CONSTRAINT "NpcRelationship_realUserId_fkey" FOREIGN KEY ("realUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
