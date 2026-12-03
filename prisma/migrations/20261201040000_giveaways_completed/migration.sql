-- Giveaways (free-giveaway exchanges) build a separate "giving back" record
-- for the giver instead of moving the trade star rating.
ALTER TABLE "profiles" ADD COLUMN "giveaways_completed" INTEGER NOT NULL DEFAULT 0;
