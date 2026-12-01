-- Business accounts may additionally opt into the directory's People tab with
-- their personal public profile (separate from their business listing).
ALTER TABLE "profiles" ADD COLUMN "list_in_people" BOOLEAN NOT NULL DEFAULT false;
