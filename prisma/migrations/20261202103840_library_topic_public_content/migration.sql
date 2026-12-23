-- CreateTable
CREATE TABLE "public"."library_topic_public_contents" (
    "slug" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_topic_public_contents_pkey" PRIMARY KEY ("slug")
);
