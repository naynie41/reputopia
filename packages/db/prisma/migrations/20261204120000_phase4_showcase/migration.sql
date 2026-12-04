-- Phase 4: practitioner portfolio. Expand-only (new enum, new table, defaulted column),
-- so the previous app version keeps running against this schema.

-- CreateEnum
CREATE TYPE "RepVisibility" AS ENUM ('PRIVATE', 'SHOWCASE', 'PUBLIC');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "publicProfileEnabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Showcase" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "visibility" "RepVisibility" NOT NULL DEFAULT 'PRIVATE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Showcase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Showcase_sessionId_key" ON "Showcase"("sessionId");

-- CreateIndex
CREATE INDEX "Showcase_userId_visibility_idx" ON "Showcase"("userId", "visibility");

-- AddForeignKey
ALTER TABLE "Showcase" ADD CONSTRAINT "Showcase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Showcase" ADD CONSTRAINT "Showcase_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;
