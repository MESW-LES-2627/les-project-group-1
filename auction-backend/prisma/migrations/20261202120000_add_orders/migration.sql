-- Orders: the record of a paid auction transaction.

CREATE TABLE IF NOT EXISTS "orders" (
  "id"                       SERIAL PRIMARY KEY,
  "winner_id"                INTEGER NOT NULL,
  "listing_id"               INTEGER,
  "user_id"                  INTEGER,
  "club_id"                  INTEGER,
  "item_name"                TEXT NOT NULL,
  "buyer_email"              TEXT,
  "buyer_username"           TEXT NOT NULL,
  "shipping_address"         JSONB NOT NULL,
  "amount"                   DECIMAL(10, 2) NOT NULL,
  "currency"                 TEXT NOT NULL DEFAULT 'eur',
  "payment_status"           TEXT NOT NULL DEFAULT 'paid',
  "stripe_session_id"        TEXT NOT NULL,
  "stripe_payment_intent_id" TEXT,
  "created_at"               TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "paid_at"                  TIMESTAMPTZ(6)
);

-- One order per winner 
ALTER TABLE "orders"
  DROP CONSTRAINT IF EXISTS "orders_winner_id_key";
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_winner_id_key" UNIQUE ("winner_id");

-- The Stripe webhook may deliver the same event more than once
ALTER TABLE "orders"
  DROP CONSTRAINT IF EXISTS "orders_stripe_session_id_key";
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_stripe_session_id_key" UNIQUE ("stripe_session_id");

-- Foreign keys
ALTER TABLE "orders"
  DROP CONSTRAINT IF EXISTS "orders_winner_id_fkey";
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_winner_id_fkey"
  FOREIGN KEY ("winner_id") REFERENCES "winners"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "orders"
  DROP CONSTRAINT IF EXISTS "orders_listing_id_fkey";
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_listing_id_fkey"
  FOREIGN KEY ("listing_id") REFERENCES "listings"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "orders"
  DROP CONSTRAINT IF EXISTS "orders_user_id_fkey";
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "orders"
  DROP CONSTRAINT IF EXISTS "orders_club_id_fkey";
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_club_id_fkey"
  FOREIGN KEY ("club_id") REFERENCES "clubs"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- payment_status
ALTER TABLE "orders"
  DROP CONSTRAINT IF EXISTS "orders_payment_status_check";
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_payment_status_check"
  CHECK ("payment_status" IN ('pending', 'paid', 'failed', 'refunded'));

-- Indexes for the two read paths: buyer's orders and club's sales.
CREATE INDEX IF NOT EXISTS "orders_user_id_created_at_idx"
  ON "orders" ("user_id", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "orders_club_id_created_at_idx"
  ON "orders" ("club_id", "created_at" DESC);