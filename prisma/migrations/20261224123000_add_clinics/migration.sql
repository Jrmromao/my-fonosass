-- CreateEnum
CREATE TYPE "public"."ClinicStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "public"."ClinicMemberStatus" AS ENUM ('INVITED', 'ACTIVE', 'ENDED');

-- CreateEnum
CREATE TYPE "public"."ClinicBilling" AS ENUM ('CLINIC', 'SELF');

-- CreateEnum
CREATE TYPE "public"."ContinuationChoice" AS ENUM ('OWN_SUBSCRIPTION', 'FREE_ACCOUNT');

-- CreateEnum
CREATE TYPE "public"."HandleKind" AS ENUM ('PROFILE', 'CLINIC');

-- AlterEnum
ALTER TYPE "public"."ConsentType" ADD VALUE 'CLINIC_PAGE';

-- CreateTable
CREATE TABLE "public"."clinics" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "cnpj" TEXT NOT NULL,
    "showCnpj" BOOLEAN NOT NULL DEFAULT false,
    "cep" TEXT NOT NULL,
    "street" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "complement" TEXT,
    "neighborhood" TEXT NOT NULL,
    "uf" TEXT NOT NULL,
    "cityIbgeCode" INTEGER NOT NULL,
    "whatsapp" TEXT NOT NULL,
    "phone" TEXT,
    "hours" TEXT,
    "instagram" TEXT,
    "website" TEXT,
    "bio" TEXT,
    "logoKey" TEXT,
    "status" "public"."ClinicStatus" NOT NULL DEFAULT 'DRAFT',
    "rejectionReason" TEXT,
    "needsReview" BOOLEAN NOT NULL DEFAULT false,
    "suspended" BOOLEAN NOT NULL DEFAULT false,
    "suspendedAt" TIMESTAMP(3),
    "published" BOOLEAN NOT NULL DEFAULT false,
    "submittedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "seatLimit" INTEGER NOT NULL DEFAULT 5,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clinics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."clinic_members" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "userId" TEXT,
    "invitedEmail" TEXT,
    "tokenHash" TEXT,
    "status" "public"."ClinicMemberStatus" NOT NULL DEFAULT 'INVITED',
    "billing" "public"."ClinicBilling" NOT NULL DEFAULT 'CLINIC',
    "pendingBilling" "public"."ClinicBilling",
    "ownCancelScheduled" BOOLEAN NOT NULL DEFAULT false,
    "invitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "accessUntil" TIMESTAMP(3),
    "continuationAskedAt" TIMESTAMP(3),
    "continuationChoice" "public"."ContinuationChoice",
    "reminderSentAt" TIMESTAMP(3),
    "endNoticeSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clinic_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."public_handles" (
    "handle" TEXT NOT NULL,
    "kind" "public"."HandleKind" NOT NULL,
    "profileId" TEXT,
    "clinicId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "public_handles_pkey" PRIMARY KEY ("handle")
);

-- CreateIndex
CREATE UNIQUE INDEX "clinics_ownerId_key" ON "public"."clinics"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "clinics_handle_key" ON "public"."clinics"("handle");

-- CreateIndex
CREATE INDEX "clinics_uf_cityIbgeCode_status_idx" ON "public"."clinics"("uf", "cityIbgeCode", "status");

-- CreateIndex
CREATE INDEX "clinics_status_needsReview_idx" ON "public"."clinics"("status", "needsReview");

-- CreateIndex
CREATE UNIQUE INDEX "clinic_members_tokenHash_key" ON "public"."clinic_members"("tokenHash");

-- CreateIndex
CREATE INDEX "clinic_members_userId_status_idx" ON "public"."clinic_members"("userId", "status");

-- CreateIndex
CREATE INDEX "clinic_members_invitedEmail_idx" ON "public"."clinic_members"("invitedEmail");

-- CreateIndex
CREATE UNIQUE INDEX "clinic_members_clinicId_userId_key" ON "public"."clinic_members"("clinicId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "clinic_members_clinicId_invitedEmail_key" ON "public"."clinic_members"("clinicId", "invitedEmail");

-- CreateIndex
CREATE UNIQUE INDEX "public_handles_profileId_key" ON "public"."public_handles"("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "public_handles_clinicId_key" ON "public"."public_handles"("clinicId");

-- AddForeignKey
ALTER TABLE "public"."clinics" ADD CONSTRAINT "clinics_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."clinic_members" ADD CONSTRAINT "clinic_members_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "public"."clinics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."clinic_members" ADD CONSTRAINT "clinic_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."public_handles" ADD CONSTRAINT "public_handles_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "public"."public_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."public_handles" ADD CONSTRAINT "public_handles_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "public"."clinics"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Exactly one owner per handle (docs/specs/clinicas, D2).
ALTER TABLE "public"."public_handles" ADD CONSTRAINT "public_handles_one_owner_check"
  CHECK (("profileId" IS NOT NULL) <> ("clinicId" IS NOT NULL));

-- One clinic-paid seat per professional (D4a).
CREATE UNIQUE INDEX "clinic_members_one_paid_seat_idx" ON "public"."clinic_members"("userId")
  WHERE "status" = 'ACTIVE' AND "billing" = 'CLINIC';

-- Existing profile usernames join the shared /@ namespace.
INSERT INTO "public"."public_handles" ("handle", "kind", "profileId")
SELECT "slug", 'PROFILE', "id" FROM "public"."public_profiles" WHERE "slug" IS NOT NULL;
