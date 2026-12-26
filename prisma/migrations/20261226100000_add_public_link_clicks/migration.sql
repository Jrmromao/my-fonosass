-- CreateTable
CREATE TABLE "public"."public_link_click_daily" (
    "id" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "source" TEXT NOT NULL DEFAULT '',
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "public_link_click_daily_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "public_link_click_daily_handle_day_idx" ON "public"."public_link_click_daily"("handle", "day");

-- CreateIndex
CREATE UNIQUE INDEX "public_link_click_daily_handle_day_source_key" ON "public"."public_link_click_daily"("handle", "day", "source");

-- AddForeignKey
ALTER TABLE "public"."public_link_click_daily" ADD CONSTRAINT "public_link_click_daily_handle_fkey" FOREIGN KEY ("handle") REFERENCES "public"."public_handles"("handle") ON DELETE CASCADE ON UPDATE CASCADE;

