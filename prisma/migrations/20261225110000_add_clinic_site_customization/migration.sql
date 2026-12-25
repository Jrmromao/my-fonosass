-- CreateEnum
CREATE TYPE "public"."ClinicTheme" AS ENUM ('PADRAO', 'OCEANO', 'ESMERALDA', 'AMETISTA', 'TERRA', 'GRAFITE');

-- AlterTable
ALTER TABLE "public"."clinics" ADD COLUMN     "coverKey" TEXT,
ADD COLUMN     "services" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "theme" "public"."ClinicTheme" NOT NULL DEFAULT 'PADRAO';

