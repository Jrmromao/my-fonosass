-- CreateEnum
CREATE TYPE "public"."EmailStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "public"."account_events" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clinicId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "type" TEXT NOT NULL,
    "metadata" JSONB,
    "dedupeKey" TEXT,
    "emailStatus" "public"."EmailStatus",
    "emailAttempts" INTEGER NOT NULL DEFAULT 0,
    "emailSentAt" TIMESTAMP(3),

    CONSTRAINT "account_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "account_events_dedupeKey_key" ON "public"."account_events"("dedupeKey");

-- CreateIndex
CREATE INDEX "account_events_userId_createdAt_idx" ON "public"."account_events"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "account_events_clinicId_createdAt_idx" ON "public"."account_events"("clinicId", "createdAt");

-- CreateIndex
CREATE INDEX "account_events_emailStatus_createdAt_idx" ON "public"."account_events"("emailStatus", "createdAt");
