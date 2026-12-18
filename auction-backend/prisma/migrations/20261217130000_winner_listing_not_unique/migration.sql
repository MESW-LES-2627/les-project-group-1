-- A relisted auction reuses the same listing row, so a listing can have more than
-- one winner (one per auction cycle). Drop the unique constraint on listing_id and
-- keep a plain index so lookups by listing stay fast.

DROP INDEX IF EXISTS "winners_listing_id_key";

CREATE INDEX IF NOT EXISTS "winners_listing_id_idx" ON "winners"("listing_id");