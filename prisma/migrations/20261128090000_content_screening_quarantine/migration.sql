-- Content-screening quarantine for needs: flag-tier hits hide the post from
-- the public list until an admin clears the flag.

ALTER TABLE "needs" ADD COLUMN "moderation_flag" TEXT;
ALTER TABLE "needs" ADD COLUMN "moderation_flagged_at" TIMESTAMPTZ;
