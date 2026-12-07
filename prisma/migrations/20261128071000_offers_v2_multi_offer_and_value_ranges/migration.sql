-- Offers v2: multi-offer lines + value ranges on needs, chosen-offer index on acceptances.

ALTER TABLE "needs" ADD COLUMN "offers" JSONB;
ALTER TABLE "needs" ADD COLUMN "need_value_low" DOUBLE PRECISION;
ALTER TABLE "needs" ADD COLUMN "need_value_high" DOUBLE PRECISION;

ALTER TABLE "acceptances" ADD COLUMN "offer_index" INTEGER;
