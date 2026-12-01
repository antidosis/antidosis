ALTER TABLE "profiles"
  ADD COLUMN "streak_days" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "last_active_date" TEXT;
