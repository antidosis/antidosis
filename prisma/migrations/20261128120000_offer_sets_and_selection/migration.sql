-- Offers v2 phase 2: acceptance picks a SET of offer lines (1..N), and the
-- need poster chooses whether offers are alternatives ("pick_one") or can be
-- combined by one fulfiller ("combine"). Backfills any same-day offer_index
-- picks into the new array before dropping the old column.

ALTER TABLE "acceptances" ADD COLUMN "offer_indexes" INTEGER[];
UPDATE "acceptances" SET "offer_indexes" = ARRAY["offer_index"] WHERE "offer_index" IS NOT NULL;
ALTER TABLE "acceptances" DROP COLUMN "offer_index";

ALTER TABLE "needs" ADD COLUMN "offer_selection" TEXT;
