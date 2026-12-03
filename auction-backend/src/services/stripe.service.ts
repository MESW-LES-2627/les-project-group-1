import Stripe from "stripe";
import { env } from "../config/env";

// Created on first use, so importing the app (for example in tests) does not
// require STRIPE_SECRET_KEY to be set.
let stripeClient: Stripe | null = null;

export function getStripe(): Stripe {
  if (!stripeClient) {
    if (!env.stripeSecretKey) throw new Error("STRIPE_SECRET_KEY is not set.");
    stripeClient = new Stripe(env.stripeSecretKey);
  }
  return stripeClient;
}

/** Tests only: replace the Stripe client with a fake (null goes back to the real one). */
export function setStripeClient(client: Stripe | null) {
  stripeClient = client;
}

/** Link to our checkout page, where the winner confirms shipping before paying. */
export function checkoutPageUrl(winnerId: number) {
  return `${env.frontendUrl}/checkout/${winnerId}`;
}

interface CheckoutInput {
  winnerId: number;
  itemName: string;
  amountEuros: number;
  email?: string;
}

/** Creates a hosted Stripe Checkout session (test mode with a test key) for a won item. */
export async function createCheckoutSession({ winnerId, itemName, amountEuros, email }: CheckoutInput) {
  const session = await getStripe().checkout.sessions.create({
    mode: "payment",
    customer_email: email,
    client_reference_id: String(winnerId),
    metadata: { winnerId: String(winnerId) },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: Math.round(amountEuros * 100),
          product_data: { name: itemName },
        },
      },
    ],
    success_url: `${env.frontendUrl}/checkout/${winnerId}/success`,
    cancel_url: `${env.frontendUrl}/checkout/${winnerId}?cancelled=1`,
  });
  return { id: session.id, url: session.url! };
}

/** Expires an open session, so an old link can't charge the winner a second time. */
export async function expireCheckoutSession(sessionId: string) {
  try {
    await getStripe().checkout.sessions.expire(sessionId);
  } catch {
    // Already completed or expired: nothing to do.
  }
}
