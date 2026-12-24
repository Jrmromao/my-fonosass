-- CreateEnum
CREATE TYPE "public"."ProfileSpecialty" AS ENUM ('LINGUAGEM', 'FALA', 'MOTRICIDADE_OROFACIAL', 'VOZ', 'AUDIOLOGIA', 'DISFAGIA', 'FLUENCIA', 'APRENDIZAGEM', 'TEA', 'NEUROLOGIA');

-- CreateEnum
CREATE TYPE "public"."ProfileAgeGroup" AS ENUM ('BEBES', 'CRIANCAS', 'ADOLESCENTES', 'ADULTOS', 'IDOSOS');

-- CreateEnum
CREATE TYPE "public"."ProfileModality" AS ENUM ('PRESENCIAL', 'ONLINE', 'DOMICILIO');

-- AlterEnum
ALTER TYPE "public"."ConsentType" ADD VALUE 'PUBLIC_PROFILE';

-- CreateTable
CREATE TABLE "public"."public_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "slug" TEXT,
    "displayName" TEXT NOT NULL,
    "crfa" TEXT NOT NULL,
    "uf" TEXT NOT NULL,
    "cityIbgeCode" INTEGER NOT NULL,
    "neighborhood" TEXT,
    "specialties" "public"."ProfileSpecialty"[],
    "ageGroups" "public"."ProfileAgeGroup"[],
    "modalities" "public"."ProfileModality"[],
    "bio" TEXT,
    "whatsapp" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "includeFamilyPage" BOOLEAN NOT NULL DEFAULT true,
    "moderationBlocked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "public_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "public_profiles_userId_key" ON "public"."public_profiles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "public_profiles_slug_key" ON "public"."public_profiles"("slug");

-- CreateIndex
CREATE INDEX "public_profiles_uf_cityIbgeCode_published_idx" ON "public"."public_profiles"("uf", "cityIbgeCode", "published");

-- AddForeignKey
ALTER TABLE "public"."public_profiles" ADD CONSTRAINT "public_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
