import { prisma } from "../config/prisma";
import { NON_PAYMENT_CANCELLATION, WINNER_CANCELLED, WINNER_PAID } from "../services/paymentDeadline";

/**
 * A club's sales history. Completed sales come from paid orders, cancelled sales from winners whose
 * payment deadline passed and from listings the club or an admin cancelled. A listing can be relisted
 * after a non-payment, so cancelled sales are kept as separate history entries instead of being
 * overwritten by the new auction.
 */

export type SaleStatus = "completed" | "cancelled";

export interface ClubSale {
  id: string;
  status: SaleStatus;
  listingId: number | null;
  itemName: string;
  images: string[];
  finalPrice: number | null;
  currency: string;
  buyerUsername: string | null;
  buyerEmail: string | null;
  cancellationReason: string | null;
  paymentStatus: string | null;
  auctionEndsAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  date: Date;
}

const amount = (value: { toNumber(): number } | null | undefined) => (value ? value.toNumber() : null);

const dateKey = (value: Date | null | undefined) => (value ? value.getTime() : 0);

const orderByDate = (a: ClubSale, b: ClubSale) => dateKey(b.date) - dateKey(a.date) || b.id.localeCompare(a.id);

export async function findSalesByClub(clubId: number): Promise<ClubSale[]> {
  const [orders, paidWinners, cancelledWinners, cancelledListings] = await Promise.all([
    prisma.order.findMany({
      where: { clubId },
      select: {
        id: true,
        winnerId: true,
        amount: true,
        currency: true,
        itemName: true,
        buyerUsername: true,
        buyerEmail: true,
        paymentStatus: true,
        paidAt: true,
        createdAt: true,
        listingId: true,
        listing: { select: { id: true, title: true, images: true, auctionEndsAt: true } },
      },
    }),
    prisma.winner.findMany({
      where: { status: WINNER_PAID, listing: { is: { clubId } } },
      select: {
        id: true,
        itemName: true,
        socketId: true,
        email: true,
        winningBid: true,
        endedAt: true,
        paidAt: true,
        listingId: true,
        listing: { select: { id: true, title: true, images: true, auctionEndsAt: true } },
      },
    }),
    prisma.winner.findMany({
      where: { status: WINNER_CANCELLED, listing: { is: { clubId } } },
      select: {
        id: true,
        itemName: true,
        socketId: true,
        email: true,
        winningBid: true,
        endedAt: true,
        paymentDeadline: true,
        listingId: true,
        listing: {
          select: {
            id: true,
            title: true,
            images: true,
            auctionEndsAt: true,
            cancelledAt: true,
            cancellationReason: true,
          },
        },
      },
    }),
    prisma.listing.findMany({
      where: { clubId, cancelledAt: { not: null } },
      select: {
        id: true,
        title: true,
        images: true,
        auctionEndsAt: true,
        cancelledAt: true,
        cancellationReason: true,
      },
    }),
  ]);

  const completed: ClubSale[] = orders.map((order) => ({
    id: `order-${order.id}`,
    status: "completed",
    listingId: order.listingId ?? order.listing?.id ?? null,
    itemName: order.itemName,
    images: order.listing?.images ?? [],
    finalPrice: amount(order.amount),
    currency: order.currency,
    buyerUsername: order.buyerUsername,
    buyerEmail: order.buyerEmail,
    cancellationReason: null,
    paymentStatus: order.paymentStatus,
    auctionEndsAt: order.listing?.auctionEndsAt ?? null,
    completedAt: order.paidAt ?? order.createdAt,
    cancelledAt: null,
    date: order.paidAt ?? order.createdAt,
  }));

  // Guard against a paid winner whose order row wasn't created (for example a failed webhook write).
  const orderedWinners = new Set(orders.map((order) => order.winnerId));
  for (const winner of paidWinners) {
    if (orderedWinners.has(winner.id)) continue;
    completed.push({
      id: `winner-${winner.id}`,
      status: "completed",
      listingId: winner.listingId ?? winner.listing?.id ?? null,
      itemName: winner.itemName,
      images: winner.listing?.images ?? [],
      finalPrice: amount(winner.winningBid),
      currency: "eur",
      buyerUsername: winner.socketId,
      buyerEmail: winner.email,
      cancellationReason: null,
      paymentStatus: WINNER_PAID,
      auctionEndsAt: winner.listing?.auctionEndsAt ?? null,
      completedAt: winner.paidAt ?? winner.endedAt,
      cancelledAt: null,
      date: winner.paidAt ?? winner.endedAt,
    });
  }

  const cancelled: ClubSale[] = cancelledWinners.map((winner) => {
    const cancelledAt = winner.listing?.cancelledAt ?? winner.paymentDeadline ?? winner.endedAt;
    return {
      id: `winner-${winner.id}`,
      status: "cancelled",
      listingId: winner.listingId ?? winner.listing?.id ?? null,
      itemName: winner.itemName,
      images: winner.listing?.images ?? [],
      finalPrice: null,
      currency: "eur",
      buyerUsername: winner.socketId,
      buyerEmail: winner.email,
      cancellationReason: winner.listing?.cancellationReason ?? NON_PAYMENT_CANCELLATION,
      paymentStatus: WINNER_CANCELLED,
      auctionEndsAt: winner.listing?.auctionEndsAt ?? null,
      completedAt: null,
      cancelledAt,
      date: cancelledAt,
    };
  });

  // A non-payment cancellation is already represented by its winner. Listings without a cancelled
  // winner are the ones cancelled before an auction ended (manual cancellation by the club or admin).
  const cancelledListingIds = new Set(cancelled.map((sale) => sale.listingId).filter((id): id is number => id !== null));
  for (const listing of cancelledListings) {
    // The same non-payment cancellation is already shown from its winner. A later manual cancellation
    // of a relisted item is a separate event and stays in the history.
    if (cancelledListingIds.has(listing.id) && listing.cancellationReason === NON_PAYMENT_CANCELLATION) continue;
    cancelled.push({
      id: `listing-${listing.id}`,
      status: "cancelled",
      listingId: listing.id,
      itemName: listing.title,
      images: listing.images,
      finalPrice: null,
      currency: "eur",
      buyerUsername: null,
      buyerEmail: null,
      cancellationReason: listing.cancellationReason,
      paymentStatus: null,
      auctionEndsAt: listing.auctionEndsAt,
      completedAt: null,
      cancelledAt: listing.cancelledAt,
      date: listing.cancelledAt ?? new Date(0),
    });
  }

  return [...completed, ...cancelled].sort(orderByDate);
}

export function summarizeSales(sales: ClubSale[]) {
  const completed = sales.filter((sale) => sale.status === "completed");
  const cancelled = sales.filter((sale) => sale.status === "cancelled");
  return {
    completedCount: completed.length,
    cancelledCount: cancelled.length,
    totalRevenue: completed.reduce((sum, sale) => sum + (sale.finalPrice ?? 0), 0),
  };
}
