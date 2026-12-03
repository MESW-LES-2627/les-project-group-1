import { prisma } from "../config/prisma";
import { paymentDeadlineFor } from "../services/paymentDeadline";

export const PENDING_PAYMENT = "pending_payment";
export const PAID = "paid";

export interface WinnerInput {
  itemName: string;
  socketId: string;
  email?: string;
  winningBid: number;
  endedAt: Date;
  /** Only for the demo auction, which reuses the same item: drop its previous winner first. */
  replacePrevious?: boolean;
  /** The catalogue listing being sold. Null for the Sprint 0 demo auction. */
  listingId?: number | null;
}

export interface ShippingDetails {
  fullName: string;
  street: string;
  city: string;
  state: string | null;
  postalCode: string;
  country: string;
}

/** Saves the winner of an auction and returns the new row. */
export async function saveWinner(w: WinnerInput) {
  const data = {
    itemName: w.itemName,
    socketId: w.socketId,
    email: w.email ?? null,
    winningBid: w.winningBid,
    endedAt: w.endedAt,
    paymentDeadline: paymentDeadlineFor(w.endedAt),
    listingId: w.listingId ?? null,
  };
  // Real auctions always add a row: another auction with the same item name must not erase this order.
  if (!w.replacePrevious) return prisma.winner.create({ data });

  const [, winner] = await prisma.$transaction([
    prisma.winner.deleteMany({ where: { itemName: w.itemName } }),
    prisma.winner.create({ data }),
  ]);
  return winner;
}

export async function findWinnerBySessionId(sessionId: string) {
  return prisma.winner.findUnique({
    where: { stripeSessionId: sessionId },
    select: { id: true, status: true, paymentDeadline: true, listingId: true, email: true, itemName: true },
  });
}

/**
 * Paid orders of this email (purchase history), newest first, each with the listing it came from.
 * The winner row keeps the listing title, which is unique, so the listing is found by it.
 */
export async function findPaidByEmail(email: string) {
  const winners = await prisma.winner.findMany({
    where: { status: PAID, email: { equals: email, mode: "insensitive" } },
    orderBy: { paidAt: "desc" },
    select: { id: true, itemName: true, winningBid: true, status: true, endedAt: true, paidAt: true },
  });
  if (winners.length === 0) return [];

  const listings = await prisma.listing.findMany({
    where: { title: { in: winners.map((winner) => winner.itemName) } },
    select: { id: true, title: true, images: true, club: { select: { name: true } } },
  });
  const byTitle = new Map(listings.map((listing) => [listing.title, listing]));
  return winners.map((winner) => ({ ...winner, listing: byTitle.get(winner.itemName) ?? null }));
}

const wonItemSelect = {
  id: true,
  itemName: true,
  winningBid: true,
  status: true,
  endedAt: true,
  paymentDeadline: true,
  paidAt: true,
  shippingFullName: true,
  shippingStreet: true,
  shippingCity: true,
  shippingState: true,
  shippingPostalCode: true,
  shippingCountry: true,
} as const;

/** Every auction the user won, paid or not, newest first. */
export async function findWonByEmail(email: string) {
  return prisma.winner.findMany({
    where: { email: { equals: email, mode: "insensitive" } },
    orderBy: { endedAt: "desc" },
    select: wonItemSelect,
  });
}

/** One won item, only if it belongs to this email. */
export async function findWonItem(id: number, email: string) {
  return prisma.winner.findFirst({
    where: { id, email: { equals: email, mode: "insensitive" } },
    select: { ...wonItemSelect, stripeSessionId: true },
  });
}

/** One paid order of this email, with its listing and certificate of authenticity (purchase details). */
export async function findPaidItem(id: number, email: string) {
  const winner = await prisma.winner.findFirst({
    where: { id, status: PAID, email: { equals: email, mode: "insensitive" } },
    select: wonItemSelect,
  });
  if (!winner) return null;

  const listing = await prisma.listing.findUnique({
    where: { title: winner.itemName },
    select: {
      id: true,
      images: true,
      season: true,
      competition: true,
      club: { select: { name: true } },
      authenticityNotes: true,
      evidenceImages: true,
      certificateCode: true,
      verifiedAt: true,
    },
  });
  return { ...winner, listing };
}

/** Stores the confirmed shipping details and the Stripe session that will pay for the item. */
export async function startCheckout(id: number, shipping: ShippingDetails, stripeSessionId: string) {
  await prisma.winner.update({
    where: { id },
    data: {
      stripeSessionId,
      shippingFullName: shipping.fullName,
      shippingStreet: shipping.street,
      shippingCity: shipping.city,
      shippingState: shipping.state,
      shippingPostalCode: shipping.postalCode,
      shippingCountry: shipping.country,
    },
  });
}

/** Marks the order paid. Returns true only the first time, so repeated webhooks are harmless. */
export async function markPaid(sessionId: string) {
  const result = await prisma.winner.updateMany({
    where: { stripeSessionId: sessionId, status: { not: PAID } },
    data: { status: PAID, paidAt: new Date() },
  });
  return result.count > 0;
}

/** A finished checkout that wasn't paid: forget the session so the winner can start a new one. */
export async function clearSession(sessionId: string) {
  await prisma.winner.updateMany({
    where: { stripeSessionId: sessionId, status: { not: PAID } },
    data: { stripeSessionId: null },
  });
}
