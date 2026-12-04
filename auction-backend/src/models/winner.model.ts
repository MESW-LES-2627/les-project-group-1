import { prisma } from "../config/prisma";
import { WINNER_CANCELLED, paymentDeadlineFor } from "../services/paymentDeadline";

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

/** Listing fields needed to work out the charitable impact of a sale. */
export const donationListingSelect = {
  donationPercentage: true,
  charitableOrganization: { select: { name: true, logoUrl: true } },
} as const;

/** What a completed sale gives to charity. */
export interface Donation {
  amount: number;
  percentage: number;
  charityName: string;
  charityLogoUrl: string | null;
}

/**
 * Share of the final sale price donated to charity, rounded to the cent.
 * Works in cents so 0.1 + 0.2 style float errors never reach the order.
 */
export function donationAmount(finalPrice: number, percentage: number): number {
  const cents = Math.round(finalPrice * 100);
  return Math.round((cents * percentage) / 100) / 100;
}

/** The donation of a sale, or null when the listing had no charity or no percentage. */
export function toDonation(
  finalPrice: number,
  listing:
    | { donationPercentage: number | null; charitableOrganization: { name: string; logoUrl: string | null } | null }
    | null
    | undefined,
): Donation | null {
  const percentage = listing?.donationPercentage;
  const charity = listing?.charitableOrganization;
  if (!charity || percentage == null || percentage <= 0) return null;
  return {
    amount: donationAmount(finalPrice, percentage),
    percentage,
    charityName: charity.name,
    charityLogoUrl: charity.logoUrl,
  };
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

  if (w.replacePrevious) {
    // Demo resets reuse the same item, so keep only its latest winner.
    const [, created] = await prisma.$transaction([
      prisma.winner.deleteMany({ where: { itemName: w.itemName } }),
      prisma.winner.create({ data }),
    ]);
    return created;
  }

  return prisma.winner.create({ data });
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
    select: { id: true, title: true, images: true, club: { select: { name: true } }, ...donationListingSelect },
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
  listingId: true,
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
    select: { ...wonItemSelect, stripeSessionId: true, listing: { select: donationListingSelect } },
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
      ...donationListingSelect,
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

/** What the club and the admin see about who won an auction. */
export interface AuctionWinner {
  username: string;
  amount: number;
  status: string;
  endedAt: Date;
  donation: Donation | null;
}

/**
 * The latest winner of each listing, by listing id. A listing relisted after a non-payment
 * cancellation can have had more than one winner. Cancelled sales are ignored, so the winner of an
 * earlier auction never shows up on the new one.
 */
export async function findLatestWinners(listingIds: number[]) {
  const latest = new Map<number, AuctionWinner>();
  if (listingIds.length === 0) return latest;

  const rows = await prisma.winner.findMany({
    where: { listingId: { in: listingIds }, status: { not: WINNER_CANCELLED } },
    orderBy: [{ endedAt: "desc" }, { id: "desc" }],
    select: {
      listingId: true,
      socketId: true,
      winningBid: true,
      status: true,
      endedAt: true,
      listing: { select: donationListingSelect },
    },
  });
  for (const row of rows) {
    if (row.listingId === null || latest.has(row.listingId)) continue;
    latest.set(row.listingId, {
      username: row.socketId,
      amount: row.winningBid.toNumber(),
      status: row.status,
      endedAt: row.endedAt,
      donation: row.status === PAID ? toDonation(row.winningBid.toNumber(), row.listing) : null,
    });
  }
  return latest;
}

/** Finds a winner row by its active Stripe checkout session ID. */
export async function findWinnerBySessionId(sessionId: string) {
  return prisma.winner.findUnique({
    where: { stripeSessionId: sessionId },
  });
}