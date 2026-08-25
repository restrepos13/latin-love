-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isNpc" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "NpcProfile" (
    "userId" TEXT NOT NULL,
    "systemPrompt" TEXT NOT NULL,
    "replyDelayMinMs" INTEGER NOT NULL DEFAULT 2000,
    "replyDelayMaxMs" INTEGER NOT NULL DEFAULT 6000,

    CONSTRAINT "NpcProfile_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "NpcProfile" ADD CONSTRAINT "NpcProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
