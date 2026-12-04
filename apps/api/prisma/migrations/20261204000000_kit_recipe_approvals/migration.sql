CREATE TYPE "KitRecipeRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "KitRecipeRequest" (
  "id" TEXT NOT NULL,
  "kitId" TEXT NOT NULL,
  "baseUpdatedAt" TIMESTAMP(3) NOT NULL,
  "changes" JSONB NOT NULL,
  "status" "KitRecipeRequestStatus" NOT NULL DEFAULT 'PENDING',
  "requestedById" TEXT NOT NULL,
  "reviewedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  CONSTRAINT "KitRecipeRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "KitRecipeRequest_kitId_createdAt_idx" ON "KitRecipeRequest"("kitId", "createdAt");
CREATE UNIQUE INDEX "KitRecipeRequest_one_pending_per_kit" ON "KitRecipeRequest"("kitId") WHERE "status" = 'PENDING';

ALTER TABLE "KitRecipeRequest" ADD CONSTRAINT "KitRecipeRequest_kitId_fkey" FOREIGN KEY ("kitId") REFERENCES "Kit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KitRecipeRequest" ADD CONSTRAINT "KitRecipeRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KitRecipeRequest" ADD CONSTRAINT "KitRecipeRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
