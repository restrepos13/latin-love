-- AlterTable
ALTER TABLE "User" ADD COLUMN     "incompleteSignupNudgeSentAt" TIMESTAMP(3),
ADD COLUMN     "signupSource" TEXT;
