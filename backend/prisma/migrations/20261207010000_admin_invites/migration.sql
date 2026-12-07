ALTER TABLE "AdminAccount"
ADD COLUMN "role" TEXT NOT NULL DEFAULT 'admin';

UPDATE "AdminAccount"
SET "role" = 'owner'
WHERE "id" = 'primary';

CREATE TABLE "AdminInvite" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "claimedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdminInvite_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AdminInvite_tokenHash_key" ON "AdminInvite"("tokenHash");
CREATE INDEX "AdminInvite_email_claimedAt_expiresAt_idx"
ON "AdminInvite"("email", "claimedAt", "expiresAt");
