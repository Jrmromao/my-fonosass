-- AlterTable
ALTER TABLE "public"."clinics" ADD COLUMN     "amenities" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "foundedYear" INTEGER,
ADD COLUMN     "photoKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "story" TEXT,
ADD COLUMN     "techLeadCrfa" TEXT,
ADD COLUMN     "techLeadName" TEXT;

