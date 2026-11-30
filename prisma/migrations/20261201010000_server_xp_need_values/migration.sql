-- Server-side gamification XP (single source of truth) + need value fields.

ALTER TABLE "profiles" ADD COLUMN "xp" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "needs" ADD COLUMN "need_value" DOUBLE PRECISION;
ALTER TABLE "needs" ADD COLUMN "available_days" TEXT;

CREATE TABLE "xp_events" (
  "id" TEXT NOT NULL,
  "profile_id" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "ref_id" TEXT,
  "amount" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "xp_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "xp_events_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "xp_events_profile_id_action_ref_id_key" ON "xp_events"("profile_id", "action", "ref_id");
CREATE INDEX "xp_events_profile_id_created_at_idx" ON "xp_events"("profile_id", "created_at");
