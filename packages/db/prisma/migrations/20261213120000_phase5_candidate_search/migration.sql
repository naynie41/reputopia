-- Phase 5: candidate search. Expand-only (new enum, nullable columns, indexes), so the
-- previous app version keeps running against this schema.

-- CreateEnum
CREATE TYPE "Availability" AS ENUM ('OPEN', 'PASSIVE', 'NOT_LOOKING');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "availability" "Availability";

-- AlterTable
ALTER TABLE "SkillProfile" ADD COLUMN     "lastRepAt" TIMESTAMP(3);

-- Backfill: last scored rep per practitioner, from existing COMPLETE scores.
UPDATE "SkillProfile" sp
SET "lastRepAt" = s."last"
FROM (
  SELECT "subjectUserId", MAX("updatedAt") AS "last"
  FROM "Score"
  WHERE "status" = 'COMPLETE'
  GROUP BY "subjectUserId"
) s
WHERE sp."userId" = s."subjectUserId";

-- CreateIndex
CREATE INDEX "User_experienceLevel_idx" ON "User"("experienceLevel");

-- CreateIndex
CREATE INDEX "User_availability_idx" ON "User"("availability");

-- CreateIndex
CREATE INDEX "User_industries_idx" ON "User" USING GIN ("industries");

-- CreateIndex
CREATE INDEX "SkillProfile_discovery_idx" ON "SkillProfile"("discovery");

-- CreateIndex
CREATE INDEX "SkillProfile_objection_idx" ON "SkillProfile"("objection");

-- CreateIndex
CREATE INDEX "SkillProfile_dmSetting_idx" ON "SkillProfile"("dmSetting");

-- CreateIndex
CREATE INDEX "SkillProfile_closing_idx" ON "SkillProfile"("closing");

-- CreateIndex
CREATE INDEX "SkillProfile_repsCount_idx" ON "SkillProfile"("repsCount");

-- CreateIndex
CREATE INDEX "SkillProfile_lastRepAt_idx" ON "SkillProfile"("lastRepAt");
