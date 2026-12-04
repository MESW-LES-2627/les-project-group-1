import type { Request, Response } from "express";
import { prisma } from "../config/prisma";
import * as User from "../models/user.model";
import * as Winner from "../models/winner.model";
import { createCheckoutSession, expireCheckoutSession, getStripe } from "../services/stripe.service";
import { canPay, expireOverduePayments } from "../services/paymentDeadline";
import { validateShipping } from "../utils/shippingValidation";

type WonItemRow = NonNullable<Awaited<ReturnType<typeof Winner.findWonItem>>>;

/** The shape the frontend receives for a won item. */
export function toWonItem(row: Omit<WonItemRow, "stripeSessionId" | "listing">) {
  return {
    id: row.id,
    itemName: row.itemName,
    amount: row.winningBid.toNumber(),
    status: row.status,
    endedAt: row.endedAt,
    paymentDeadline: row.paymentDeadline,
    paidAt: row.paidAt,
    listingId: row.listingId,
    shipping: row.shippingFullName
      ? {
          fullName: row.shippingFullName,
          street: row.shippingStreet,
          city: row.shippingCity,
          state: row.shippingState,
          postalCode: row.shippingPostalCode,
          country: row.shippingCountry,
        }
      : null,
  };
}

/** Loads the won item for the logged-in user, or sends the error response and returns null. */
async function loadOwnItem(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: "invalid_id" });
    return null;
  }
  const user = await User.findMe(req.user!.id);
  if (!user) {
    res.status(404).json({ error: "not_found" });
    return null;
  }
  // Someone else's order looks the same as one that doesn't exist.
  const item = await Winner.findWonItem(id, user.email);
  if (!item) {
    res.status(404).json({ error: "not_found" });
    return null;
  }
  return { user, item };
}

/** GET /api/checkout/:id: the won item shown on the checkout page. */
export async function getCheckout(req: Request, res: Response) {
  try {
    const found = await loadOwnItem(req, res);
    if (!found) return;
    const { stripeSessionId: _, listing, ...item } = found.item;
    // The confirmation page shows how much of this sale goes to charity.
    const donation = Winner.toDonation(item.winningBid.toNumber(), listing);
    return res.status(200).json({ item: { ...toWonItem(item), donation } });
  } catch (error) {
    console.error("Get checkout error:", (error as Error).message);
    return res.status(500).json({ error: "Internal server error." });
  }
}

/**
 * POST /api/checkout/:id: saves the confirmed shipping details and returns
 * the Stripe Checkout URL the browser should go to.
 */
export async function startCheckout(req: Request, res: Response) {
  try {
    const found = await loadOwnItem(req, res);
    if (!found) return;
    const { user, item } = found;

    if (item.status === Winner.PAID) return res.status(409).json({ error: "already_paid" });

    // The winner has 48 hours after the auction ends. Once that window is over the sale is cancelled.
    if (!canPay(item)) {
      await expireOverduePayments();
      return res.status(410).json({ error: "payment_deadline_passed" });
    }

    const shipping = validateShipping(req.body);
    if (!shipping.ok) return res.status(400).json({ error: shipping.error });

    // A previous attempt may have been paid while its webhook is still on the way.
    if (item.stripeSessionId) {
      const previous = await getStripe().checkout.sessions.retrieve(item.stripeSessionId);
      if (previous.payment_status === "paid") {
        await Winner.markPaid(item.stripeSessionId);
        return res.status(409).json({ error: "already_paid" });
      }
      await expireCheckoutSession(item.stripeSessionId);
    }

    const session = await createCheckoutSession({
      winnerId: item.id,
      itemName: item.itemName,
      amountEuros: item.winningBid.toNumber(),
      email: user.email,
    });
    await Winner.startCheckout(item.id, shipping.value, session.id);

    if (req.body?.saveAddress === true) {
      await prisma.address.create({ data: { userId: req.user!.id, ...shipping.value } });
    }

    return res.status(200).json({ url: session.url });
  } catch (error) {
    console.error("Start checkout error:", (error as Error).message);
    return res.status(502).json({ error: "payment_unavailable" });
  }
}
