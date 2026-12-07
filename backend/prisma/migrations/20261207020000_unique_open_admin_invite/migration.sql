CREATE UNIQUE INDEX "AdminInvite_one_unclaimed_per_email_key"
ON "AdminInvite"("email")
WHERE "claimedAt" IS NULL;
