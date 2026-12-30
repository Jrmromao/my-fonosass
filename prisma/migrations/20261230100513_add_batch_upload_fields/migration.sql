-- AlterTable
ALTER TABLE "public"."Activity" ADD COLUMN     "fromBatch" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "public"."ActivityFile" ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0;
