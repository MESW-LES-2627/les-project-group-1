import type { Server } from "socket.io";
import { prisma } from "../config/prisma";
import { sendEmail } from "./email.service";
import { expireCheckoutSession } from "./stripe.service";

/**
 * Payment deadlines: when an auction ends its winner has 48 hours to pay. Once the deadline passes
 * the sale is cancelled, the auction is marked as cancelled (so the club can relist the item), and
 * the winner is told by email. The Stripe checkout session is expired too, so the old payment link
 * cannot be used after the deadline.
 */

export const PAYMENT_WINDOW_MS = 48 * 60 * 60 * 1000;

export const WINNER_PENDING = "pending_payment";
export const WINNER_PAID = "paid";
export const WINNER_CANCELLED = "cancelled";

export const NON_PAYMENT_CANCELLATION = "non_payment";

type DateLike = Date | number | string | null | undefined;

const time = (value: DateLike) => (value === null || value === undefined ? null : new Date(value).getTime());

/** The moment a winner stops being allowed to pay: 48 hours after the auction ended. */
export function paymentDeadlineFor(endedAt: DateLike): Date {
  return new Date(time(endedAt)! + PAYMENT_WINDOW_MS);
}

export function paymentExpired(deadline: DateLike, now = Date.now()): boolean {
  const at = time(deadline);
  return at !== null && now >= at;
}

export type PaymentState = "paid" | "cancelled" | "pending" | "expired";

/** What the sale looks like now, combining the stored winner status and the deadline. */
export function paymentState(
  winner: { status: string; paymentDeadline: DateLike },
  now = Date.now()
): PaymentState {
  if (winner.status === WINNER_PAID) return "paid";
  if (winner.status === WINNER_CANCELLED) return "cancelled";
  if (paymentExpired(winner.paymentDeadline, now)) return "expired";
  return "pending";
}

/** A payment may only be accepted while the sale is still waiting for it and the deadline hasn't passed. */
export function canPay(winner: { status: string; paymentDeadline: DateLike }, now = Date.now()): boolean {
  return winner.status === WINNER_PENDING && !paymentExpired(winner.paymentDeadline, now);
}

/**
 * Cancels every sale whose 48-hour window has passed. Safe to call repeatedly and after a restart:
 * each winner is claimed with one conditional update, so two timer ticks cannot cancel it twice.
 * Returns how many sales were cancelled.
 */
export async function expireOverduePayments(io?: Server, now = Date.now()) {
  const overdue = await prisma.winner.findMany({
    where: { status: WINNER_PENDING, paymentDeadline: { not: null, lte: new Date(now) } },
    select: { id: true, email: true, listingId: true, stripeSessionId: true, itemName: true },
  });

  let cancelled = 0;
  for (const winner of overdue) {
    // Claim the winner and cancel its listing together, so a crash can't leave the sale half-cancelled.
    const claimed = await prisma.$transaction(async (tx) => {
      const updated = await tx.winner.updateMany({
        where: { id: winner.id, status: WINNER_PENDING },
        data: { status: WINNER_CANCELLED },
      });
      if (updated.count === 0) return false; // another tick or the webhook got there first

      if (winner.listingId !== null) {
        await tx.listing.updateMany({
          where: { id: winner.listingId, cancelledAt: null },
          data: { cancelledAt: new Date(now), cancellationReason: NON_PAYMENT_CANCELLATION },
        });
      }
      return true;
    });
    if (!claimed) continue;
    cancelled += 1;

    if (winner.listingId !== null) {
      io?.to(`auction:${winner.listingId}`).emit("auction_cancelled");
    }

    if (winner.stripeSessionId) {
      await expireCheckoutSession(winner.stripeSessionId);
    }

    if (winner.email) {
      await sendEmail(
        winner.email,
        `Payment deadline passed: ${winner.itemName}`,
        `<p>The 48-hour payment window for <strong>${winner.itemName}</strong> has ended, so the sale was cancelled.</p>
         <p>The item has been returned to the club, which may relist it.</p>`,
      ).catch((err) => console.error("Could not send deadline email:", err));
    }
  }

  return cancelled;
}
