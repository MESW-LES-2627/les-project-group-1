import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import type { AddressInfo } from "node:net";

process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || "sk_test_club_sales_ci";
process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || "whsec_test_club_sales_ci";
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || "re_test_club_sales_ci";

const { httpServer } = await import("../src/app");
const { prisma } = await import("../src/config/prisma");

/**
 * The club's sales history: completed sales (with the final price) and cancelled sales (including
 * non-payment cancellations whose listing was relisted later). Everything uses the test prefix and is
 * removed at the end.
 */

const PREFIX = "test-club-sales";
const PASSWORD = "salespassword123";
const HOUR = 60 * 60 * 1000;

let baseUrl = "";
let clubToken = "";
let otherClubToken = "";
let buyerToken = "";
let clubId = 0;
let otherClubId = 0;
let categoryId = 0;
let titleCount = 0;

async function createUser(name: string, role: "CLUB" | "BUYER") {
  const user = await prisma.user.create({
    data: {
      username: `${PREFIX}-${name}`,
      email: `${PREFIX}-${name}@feup.pt`,
      passwordHash: await Bun.password.hash(PASSWORD, { algorithm: "argon2id" }),
      country: "PT",
      role,
    },
  });
  let id = 0;
  if (role === "CLUB") {
    const club = await prisma.club.create({
      data: { userId: user.id, slug: `${PREFIX}-${name}`, name: `${PREFIX} ${name}`, status: "approved" },
    });
    id = club.id;
  }
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: user.email, password: PASSWORD }),
  });
  const data: any = await res.json();
  return { token: data.token as string, clubId: id };
}

async function cleanUp() {
  await prisma.order.deleteMany({ where: { club: { slug: { startsWith: PREFIX } } } });
  await prisma.winner.deleteMany({ where: { listing: { club: { slug: { startsWith: PREFIX } } } } });
  await prisma.bid.deleteMany({ where: { listing: { club: { slug: { startsWith: PREFIX } } } } });
  await prisma.listing.deleteMany({ where: { club: { slug: { startsWith: PREFIX } } } });
  await prisma.club.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: PREFIX } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
}

async function makeListing(
  targetClubId = clubId,
  data: { status?: string; cancelledAt?: Date | null; cancellationReason?: string | null } = {}
) {
  const now = Date.now();
  return prisma.listing.create({
    data: {
      clubId: targetClubId,
      categoryId,
      title: `${PREFIX} item ${++titleCount}`,
      description: "An item sold or cancelled in the club sales tests.",
      images: ["/images/items/sl-benfica/squad-front.png"],
      status: data.status ?? "verified",
      startingPrice: 100,
      verifiedAt: new Date(now - 3 * HOUR),
      auctionStartsAt: new Date(now - 2 * HOUR),
      auctionEndsAt: new Date(now - HOUR),
      cancelledAt: data.cancelledAt ?? null,
      cancellationReason: data.cancellationReason ?? null,
    },
  });
}

async function makeCompletedSale(targetClubId = clubId, amount = 250) {
  const listing = await makeListing(targetClubId);
  const winner = await prisma.winner.create({
    data: {
      itemName: listing.title,
      socketId: `${PREFIX}-buyer`,
      email: `${PREFIX}-buyer@feup.pt`,
      winningBid: amount,
      status: "paid",
      listingId: listing.id,
      endedAt: new Date(Date.now() - HOUR),
      paidAt: new Date(Date.now() - 30 * 60 * 1000),
      paymentDeadline: new Date(Date.now() + HOUR),
    },
  });
  const order = await prisma.order.create({
    data: {
      winnerId: winner.id,
      listingId: listing.id,
      clubId: targetClubId,
      itemName: listing.title,
      buyerUsername: `${PREFIX}-buyer`,
      buyerEmail: `${PREFIX}-buyer@feup.pt`,
      shippingAddress: { fullName: "Ana Buyer", street: "Rua A", city: "Porto", country: "PT" },
      amount,
      currency: "eur",
      paymentStatus: "paid",
      stripeSessionId: `cs_test_${PREFIX}_${winner.id}`,
      paidAt: new Date(Date.now() - 30 * 60 * 1000),
    },
  });
  return { listing, winner, order };
}

async function makeNonPaymentCancellation(targetClubId = clubId) {
  // The listing may already have been relisted, so it is intentionally not marked as cancelled.
  const listing = await makeListing(targetClubId, { status: "draft" });
  const winner = await prisma.winner.create({
    data: {
      itemName: listing.title,
      socketId: `${PREFIX}-buyer`,
      email: `${PREFIX}-buyer@feup.pt`,
      winningBid: 180,
      status: "cancelled",
      listingId: listing.id,
      endedAt: new Date(Date.now() - 3 * HOUR),
      paymentDeadline: new Date(Date.now() - HOUR),
    },
  });
  return { listing, winner };
}

async function makeManualCancellation(targetClubId = clubId) {
  return makeListing(targetClubId, { cancelledAt: new Date(), cancellationReason: "manual" });
}

function api(path: string, token = clubToken) {
  return fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${token}` } });
}

beforeAll(async () => {
  if (!httpServer.listening) {
    await new Promise<void>((resolve, reject) => {
      httpServer.once("error", reject);
      httpServer.listen(0, "127.0.0.1", resolve);
    });
  }
  baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

  await cleanUp();
  const category = await prisma.category.create({ data: { slug: PREFIX, name: `${PREFIX} category` } });
  categoryId = category.id;

  const club = await createUser("club", "CLUB");
  clubToken = club.token;
  clubId = club.clubId;
  const other = await createUser("other", "CLUB");
  otherClubToken = other.token;
  otherClubId = other.clubId;
  buyerToken = (await createUser("buyer", "BUYER")).token;
});

afterAll(async () => {
  await cleanUp();
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
});

describe("GET /api/clubs/me/sales", () => {
  it("returns completed sales with their final price and cancelled sales", async () => {
    const completed = await makeCompletedSale(clubId, 250);
    const nonPayment = await makeNonPaymentCancellation();
    const manual = await makeManualCancellation();

    const res = await api("/api/clubs/me/sales?limit=100");
    expect(res.status).toBe(200);
    const data: any = await res.json();

    expect(data.total).toBe(3);
    expect(data.summary).toMatchObject({ completedCount: 1, cancelledCount: 2, totalRevenue: 250 });

    const completedSale = data.items.find((sale: any) => sale.listingId === completed.listing.id);
    expect(completedSale).toMatchObject({
      status: "completed",
      itemName: completed.listing.title,
      finalPrice: 250,
      buyerUsername: `${PREFIX}-buyer`,
    });

    const nonPaymentSale = data.items.find((sale: any) => sale.listingId === nonPayment.listing.id);
    expect(nonPaymentSale).toMatchObject({
      status: "cancelled",
      finalPrice: null,
      cancellationReason: "non_payment",
    });

    const manualSale = data.items.find((sale: any) => sale.listingId === manual.id);
    expect(manualSale).toMatchObject({ status: "cancelled", finalPrice: null, cancellationReason: "manual" });
  });

  it("filters completed sales", async () => {
    const res = await api("/api/clubs/me/sales?status=completed&limit=100");
    expect(res.status).toBe(200);
    const data: any = await res.json();
    expect(data.items.length).toBeGreaterThan(0);
    expect(data.items.every((sale: any) => sale.status === "completed")).toBe(true);
    expect(data.items.every((sale: any) => typeof sale.finalPrice === "number")).toBe(true);
  });

  it("filters cancelled sales", async () => {
    const res = await api("/api/clubs/me/sales?status=cancelled&limit=100");
    expect(res.status).toBe(200);
    const data: any = await res.json();
    expect(data.items.length).toBeGreaterThan(0);
    expect(data.items.every((sale: any) => sale.status === "cancelled")).toBe(true);
    expect(data.items.every((sale: any) => sale.finalPrice === null)).toBe(true);
  });

  it("keeps a cancelled sale in the history after the item is relisted", async () => {
    const { listing } = await makeNonPaymentCancellation();
    await prisma.listing.update({
      where: { id: listing.id },
      data: { status: "draft", cancelledAt: null, cancellationReason: null },
    });

    const data: any = await (await api("/api/clubs/me/sales?status=cancelled&limit=100")).json();
    const found = data.items.find((sale: any) => sale.listingId === listing.id);
    expect(found).toBeDefined();
    expect(found.cancellationReason).toBe("non_payment");
  });

  it("paginates the history", async () => {
    const first: any = await (await api("/api/clubs/me/sales?limit=1&page=1")).json();
    const second: any = await (await api("/api/clubs/me/sales?limit=1&page=2")).json();

    expect(first.items).toHaveLength(1);
    expect(second.items).toHaveLength(1);
    expect(first.items[0].id).not.toBe(second.items[0].id);
    expect(first.total).toBeGreaterThan(1);
  });

  it("rejects an unknown status", async () => {
    const res = await api("/api/clubs/me/sales?status=refunded");
    expect(res.status).toBe(400);
    expect(((await res.json()) as any).error).toBe("invalid_status");
  });

  it("only returns the logged-in club's sales", async () => {
    const otherSale = await makeCompletedSale(otherClubId, 999);

    const data: any = await (await api("/api/clubs/me/sales?limit=100")).json();
    expect(data.items.map((sale: any) => sale.listingId)).not.toContain(otherSale.listing.id);

    const otherData: any = await (await api("/api/clubs/me/sales?limit=100", otherClubToken)).json();
    expect(otherData.items.map((sale: any) => sale.listingId)).toContain(otherSale.listing.id);
    expect(otherData.summary.totalRevenue).toBe(999);
  });

  it("lets buyers use the shared orders endpoint for the same history", async () => {
    const res = await api("/api/orders/club?status=cancelled", buyerToken);
    expect(res.status).toBe(403);
    expect(((await res.json()) as any).error).toBe("club_only");

    const clubRes = await api("/api/orders/club?status=completed");
    expect(clubRes.status).toBe(200);
    const data: any = await clubRes.json();
    expect(data.items.every((sale: any) => sale.status === "completed")).toBe(true);
  });
});
