-- AlterTable
ALTER TABLE "public"."clinics" ADD COLUMN     "ageGroups" TEXT[] DEFAULT ARRAY[]::TEXT[];

