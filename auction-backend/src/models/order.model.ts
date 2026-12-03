import { prisma } from "../config/prisma";
import { Prisma } from "../../generated/prisma/client";
import type Stripe from "stripe";

export const orderSelect = {
  id: true,
  itemName: true,
  buyerEmail: true,
  buyerUsername: true,
  shippingAddress: true,
  amount: true,
  currency: true,
  paymentStatus: true,
  stripeSessionId: true,
  stripePaymentIntentId: true,
  createdAt: true,
  paidAt: true,
  listingId: true,
  clubId: true,
  listing: { select: { id: true, title: true, images: true } },
  club: { select: { id: true, name: true, slug: true } },
} as const;

/**
 * Creates (or returns, if it already exists) the Order for a paid Stripe Checkout session.
 * Idempotent: the webhook may deliver the same event more than once.
 */
export async function createOrderFromSession(session: Stripe.Checkout.Session) {
  const winner = await prisma.winner.findUnique({
    where: { stripeSessionId: session.id },
  });
  if (!winner) return null;

  const md = session.metadata ?? {};
  const winnerId = Number(md.winnerId) || winner.id;
  const listingId = md.listingId ? Number(md.listingId) : null;
  const userId = md.userId ? Number(md.userId) : null;
  const clubIdFromMeta = md.clubId ? Number(md.clubId) : null;

  // Snapshot do endereço default do buyer (fallback: primeiro endereço)
  let shippingAddress: Prisma.InputJsonValue | typeof Prisma.JsonNull = Prisma.JsonNull;
  if (userId) {
    const addr = await prisma.address.findFirst({
      where: { userId },
      orderBy: { isDefault: "desc" },
    });
    if (addr) {
      shippingAddress = {
        fullName: addr.fullName,
        street: addr.street,
        city: addr.city,
        state: addr.state,
        postalCode: addr.postalCode,
        country: addr.country,
      };
    }
  }

  // Club: usa o metadata se veio; senão procura na listing
  let clubId = clubIdFromMeta;
  if (clubId === null && listingId) {
    const l = await prisma.listing.findUnique({
      where: { id: listingId },
      select: { clubId: true },
    });
    clubId = l?.clubId ?? null;
  }

  return prisma.order.upsert({
    where: { stripeSessionId: session.id },
    create: {
      winnerId,
      listingId,
      userId,
      clubId,
      itemName: winner.itemName,
      buyerEmail: session.customer_details?.email ?? winner.email,
      buyerUsername: winner.socketId,
      shippingAddress,
      amount: winner.winningBid,
      paymentStatus: "paid",
      stripeSessionId: session.id,
      stripePaymentIntentId:
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id ?? null,
      paidAt: new Date(),
    },
    update: {paymentStatus: "paid"}, 
  });
}

/** Orders of a buyer, newest first. */
export async function findOrdersByUser(userId: number, skip: number, take: number) {
  const where = { userId };
  const [items, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take,
      select: orderSelect,
    }),
    prisma.order.count({ where }),
  ]);
  return { items, total };
}

/** Orders of a club (sales), newest first. */
export async function findOrdersByClub(clubId: number, skip: number, take: number) {
  const where = { clubId };
  const [items, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take,
      select: orderSelect,
    }),
    prisma.order.count({ where }),
  ]);
  return { items, total };
}

/** A single order, scoped to a user or a club that owns it. */
export async function findOrderForUserOrClub(id: number, userId: number, clubId: number | null) {
  return prisma.order.findFirst({
    where: {
      id,
      OR: [{ userId }, ...(clubId ? [{ clubId }] : [])],
    },
    select: orderSelect,
  });
}