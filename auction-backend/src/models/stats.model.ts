import { prisma } from "../config/prisma";

/**
 * Platform-wide statistics for the admin dashboard. Sales are paid orders; auctions are verified
 * listings, whose status is derived from their dates, like everywhere else in the app.
 */

export interface RevenueMonth {
  month: string;
  revenue: number;
}

const roundCents = (value: number) => Math.round(value * 100) / 100;

const monthKey = (date: Date) =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;

const monthLabel = (date: Date) =>
  date.toLocaleString("en-US", { month: "short", timeZone: "UTC" });

type RevenueRow = {
  amount: { toNumber(): number } | number;
  paidAt: Date | null;
  createdAt: Date;
};

/** Revenue of the last 12 months, oldest first, including months without sales. */
export function buildMonthlyRevenue(rows: RevenueRow[], now = new Date()): RevenueMonth[] {
  const buckets = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (11 - index), 1));
    return { key: monthKey(date), month: monthLabel(date), revenue: 0 };
  });
  const byKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));

  for (const row of rows) {
    const date = row.paidAt ?? row.createdAt;
    const bucket = byKey.get(monthKey(date));
    if (!bucket) continue;
    const amount = typeof row.amount === "number" ? row.amount : row.amount.toNumber();
    bucket.revenue += amount;
  }

  return buckets.map(({ month, revenue }) => ({ month, revenue: roundCents(revenue) }));
}

/** Live auctions are verified, not cancelled, already open and not past their end date. */
function liveAuctionWhere(now: Date) {
  return {
    status: "verified",
    cancelledAt: null,
    OR: [{ auctionStartsAt: null }, { auctionStartsAt: { lte: now } }],
    auctionEndsAt: { gt: now },
  };
}

/** Overview totals, monthly revenue and the latest completed orders. */
export async function getOverviewStats(now = new Date()) {
  const paidOrderWhere = { paymentStatus: "paid" };

  const [revenueAggregate, totalUsers, completedOrders, liveAuctions, revenueRows, recentOrders] =
    await Promise.all([
      prisma.order.aggregate({ where: paidOrderWhere, _sum: { amount: true } }),
      prisma.user.count(),
      prisma.order.count({ where: paidOrderWhere }),
      prisma.listing.count({ where: liveAuctionWhere(now) }),
      prisma.order.findMany({
        where: paidOrderWhere,
        select: { amount: true, paidAt: true, createdAt: true },
      }),
      prisma.order.findMany({
        where: paidOrderWhere,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 5,
        select: {
          id: true,
          itemName: true,
          buyerUsername: true,
          buyerEmail: true,
          amount: true,
          currency: true,
          paymentStatus: true,
          createdAt: true,
          paidAt: true,
        },
      }),
    ]);

  return {
    totalRevenue: roundCents(Number(revenueAggregate._sum.amount ?? 0)),
    totalUsers,
    completedOrders,
    liveAuctions,
    revenueByMonth: buildMonthlyRevenue(revenueRows, now),
    recentOrders: recentOrders.map((order) => ({
      ...order,
      amount: Number(order.amount),
    })),
  };
}

type ListingDates = {
  status: string;
  auctionStartsAt: Date | null;
  auctionEndsAt: Date | null;
  cancelledAt: Date | null;
};

function countAuctionStatuses(listings: ListingDates[], now: Date) {
  const counts = { total: 0, scheduled: 0, active: 0, completed: 0, cancelled: 0 };
  for (const listing of listings) {
    if (listing.status !== "verified") continue;
    counts.total += 1;

    if (listing.cancelledAt) counts.cancelled += 1;
    else if (listing.auctionStartsAt && now < listing.auctionStartsAt) counts.scheduled += 1;
    else if (listing.auctionEndsAt && now >= listing.auctionEndsAt) counts.completed += 1;
    else counts.active += 1;
  }
  return counts;
}

/** Auction and sales statistics for the analytics page. */
export async function getAnalyticsStats(now = new Date()) {
  const paidOrderWhere = { paymentStatus: "paid" };

  const [listings, revenueAggregate, completedOrders, revenueRows] = await Promise.all([
    prisma.listing.findMany({
      select: {
        status: true,
        auctionStartsAt: true,
        auctionEndsAt: true,
        cancelledAt: true,
      },
    }),
    prisma.order.aggregate({ where: paidOrderWhere, _sum: { amount: true } }),
    prisma.order.count({ where: paidOrderWhere }),
    prisma.order.findMany({
      where: paidOrderWhere,
      select: { amount: true, paidAt: true, createdAt: true },
    }),
  ]);

  const totalRevenue = roundCents(Number(revenueAggregate._sum.amount ?? 0));
  const auctions = countAuctionStatuses(listings, now);

  return {
    auctions,
    sales: {
      completedOrders,
      totalRevenue,
      averageSalePrice: completedOrders > 0 ? roundCents(totalRevenue / completedOrders) : 0,
      revenueByMonth: buildMonthlyRevenue(revenueRows, now),
    },
  };
}
