-- A winner has 48 hours to pay. The deadline is stored so the timer can find overdue winners, and the
-- cancelled listing keeps the reason, so the club can tell a non-payment cancellation from a manual one.

ALTER TABLE "winners"
    ADD COLUMN IF NOT EXISTS "listing_id" INTEGER,
    ADD COLUMN IF NOT EXISTS "payment_deadline" TIMESTAMPTZ(6);

ALTER TABLE "listings"
    ADD COLUMN IF NOT EXISTS "cancellation_reason" TEXT;

DO $$
BEGIN
    ALTER TABLE "winners"
        ADD CONSTRAINT "winners_listing_id_fkey"
        FOREIGN KEY ("listing_id") REFERENCES "listings"("id")
        ON DELETE SET NULL ON UPDATE NO ACTION;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "winners_status_payment_deadline_idx"
    ON "winners"("status", "payment_deadline");

-- Existing winners get a deadline counted from when their auction ended.
UPDATE "winners"
SET "payment_deadline" = "ended_at" + INTERVAL '48 hours'
WHERE "payment_deadline" IS NULL;

-- Expose the cancellation reason to the public catalogue as well.
DROP VIEW IF EXISTS public_listings;

CREATE VIEW public_listings AS
  SELECT
    l.id, l.title, l.player_name, l.player_details, l.season, l.competition, l.match, l.tags,
    l.description, l.images, l.authenticity_notes, l.evidence_images, l.certificate_code,
    l.verified_at, l.starting_price::float8 AS starting_price, l.auction_ends_at,
    l.auction_starts_at, l.cancelled_at, l.cancellation_reason,
    l.charitable_organization_id, l.donation_percentage,
    c.slug AS club_slug, c.name AS club_name, c.logo_url AS club_logo_url,
    cat.slug AS category_slug, cat.name AS category_name,
    co.id AS charity_id, co.name AS charity_name, co.description AS charity_description,
    co.logo_url AS charity_logo_url, co.country AS charity_country
  FROM listings l
  JOIN clubs c ON c.id = l.club_id
  JOIN categories cat ON cat.id = l.category_id
  LEFT JOIN charitable_organizations co ON co.id = l.charitable_organization_id
  WHERE l.status = 'verified';
