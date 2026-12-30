-- CreateTable
CREATE TABLE "public"."kits" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "tip" TEXT NOT NULL,
    "ageRange" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."kit_items" (
    "id" TEXT NOT NULL,
    "kitId" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "kit_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."kit_daily_stats" (
    "id" TEXT NOT NULL,
    "kitId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "signups" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "kit_daily_stats_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "kits_slug_key" ON "public"."kits"("slug");

-- CreateIndex
CREATE INDEX "kits_published_createdAt_idx" ON "public"."kits"("published", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "kit_items_kitId_activityId_key" ON "public"."kit_items"("kitId", "activityId");

-- CreateIndex
CREATE UNIQUE INDEX "kit_daily_stats_kitId_day_key" ON "public"."kit_daily_stats"("kitId", "day");

-- AddForeignKey
ALTER TABLE "public"."kits" ADD CONSTRAINT "kits_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."kit_items" ADD CONSTRAINT "kit_items_kitId_fkey" FOREIGN KEY ("kitId") REFERENCES "public"."kits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."kit_items" ADD CONSTRAINT "kit_items_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "public"."Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."kit_daily_stats" ADD CONSTRAINT "kit_daily_stats_kitId_fkey" FOREIGN KEY ("kitId") REFERENCES "public"."kits"("id") ON DELETE CASCADE ON UPDATE CASCADE;
