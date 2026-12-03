-- Shipping details the winner confirms on the checkout page.
ALTER TABLE "winners"
  ADD COLUMN "shipping_full_name" TEXT,
  ADD COLUMN "shipping_street" TEXT,
  ADD COLUMN "shipping_city" TEXT,
  ADD COLUMN "shipping_state" TEXT,
  ADD COLUMN "shipping_postal_code" TEXT,
  ADD COLUMN "shipping_country" TEXT;
