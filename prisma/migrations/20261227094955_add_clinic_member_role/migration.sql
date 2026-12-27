-- CreateEnum
CREATE TYPE "public"."ClinicRole" AS ENUM ('PROFESSIONAL', 'ADMIN');

-- AlterTable
ALTER TABLE "public"."clinic_members" ADD COLUMN     "role" "public"."ClinicRole" NOT NULL DEFAULT 'PROFESSIONAL';

-- One administered clinic per account (docs/specs/clinica-papeis, R2).
CREATE UNIQUE INDEX "clinic_members_one_admin_idx" ON "public"."clinic_members"("userId")
  WHERE "role" = 'ADMIN' AND "status" = 'ACTIVE';
