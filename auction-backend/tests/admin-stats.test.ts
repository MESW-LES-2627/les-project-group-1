import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import type { AddressInfo } from "node:net";

const { httpServer } = await import("../src/app");
const { prisma } = await import("../src/config/prisma");

/** Admin dashboard overview and analytics statistics, computed from real platform data. */

const PREFIX = "test-admin-stats";
const PASSWORD = "adminstatspassword123";
const HOUR = 60 * 60 * 1000;

let baseUrl = "";
let adminToken = "";
let buyerToken = "";
let clubToken = "";
let clubId = 0;
let categoryId = 0;
let listingCount = 0;
let orderCount = 0;

async function createUser(name: string, role: "ADMIN" | "CLUB" | "BUYER") {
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
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: user.email, password: PASSWORD }),
  });
  const data: any = await response.json();
  return { token: data.token as string, clubId: id };
}

async function cleanUp() {
  await prisma.order.deleteMany({ where: { stripeSessionId: { startsWith: PREFIX } } });
  await prisma.winner.deleteMany({ where: { itemName: { startsWith: PREFIX } } });
  await prisma.bid.deleteMany({ where: { listing: { club: { slug: { startsWith: PREFIX } } } } });
  await prisma.listing.deleteMany({ where: { club: { slug: { startsWith: PREFIX } } } });
  await prisma.club.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: PREFIX } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
}

async function makeListing(
  data: {
    status?: string;
    startsAt?: Date | null;
    endsAt?: Date | null;
    cancelledAt?: Date | null;
  } = {}
) {
  return prisma.listing.create({
    data: {
      clubId,
      categoryId,
      title: `${PREFIX} listing ${++listingCount}`,
      description: "A listing created for the admin statistics tests.",
      status: data.status ?? "verified",
      startingPrice: 100,
      auctionStartsAt: data.startsAt ?? null,
      auctionEndsAt: data.endsAt ?? null,
      cancelledAt: data.cancelledAt ?? null,
      verifiedAt: data.status === "draft" || data.status === "pending_verification" ? null : new Date(),
    },
  });
}

async function makeOrder(
  amount: number,
  options: { createdAt?: Date; paidAt?: Date; paymentStatus?: string } = {}
) {
  const paymentStatus = options.paymentStatus ?? "paid";
  const createdAt = options.createdAt ?? new Date();
  const paidAt = paymentStatus === "paid" ? (options.paidAt ?? createdAt) : null;
  const itemName = `${PREFIX} order item ${++orderCount}`;
  const winner = await prisma.winner.create({
    data: {
      itemName,
      socketId: `${PREFIX}-buyer`,
      email: `${PREFIX}-buyer@feup.pt`,
      winningBid: amount,
      status: paymentStatus === "paid" ? "paid" : "pending_payment",
      endedAt: createdAt,
      paidAt,
    },
  });
  return prisma.order.create({
    data: {
      winnerId: winner.id,
      clubId,
      itemName,
      buyerUsername: `${PREFIX}-buyer`,
      buyerEmail: `${PREFIX}-buyer@feup.pt`,
      shippingAddress: { fullName: "Stats Buyer", street: "Rua A", city: "Porto", country: "PT" },
      amount,
      currency: "eur",
      paymentStatus,
      stripeSessionId: `${PREFIX}-session-${orderCount}`,
      createdAt,
      paidAt,
    },
  });
}

function api(path: string, token?: string) {
  return fetch(`${baseUrl}${path}`, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
}

const roundCents = (value: number) => Math.round(value * 100) / 100;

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

  adminToken = (await createUser("admin", "ADMIN")).token;
  buyerToken = (await createUser("buyer", "BUYER")).token;
  const club = await createUser("club", "CLUB");
  clubToken = club.token;
  clubId = club.clubId;
});

afterAll(async () => {
  await cleanUp();
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
});

describe("admin statistics permissions", () => {
  for (const path of ["/api/admin/stats", "/api/admin/analytics"]) {
    it(`requires authentication for ${path}`, async () => {
      const response = await api(path);
      expect(response.status).toBe(401);
    });

    it(`rejects buyers and clubs on ${path}`, async () => {
      expect((await api(path, buyerToken)).status).toBe(403);
      expect((await api(path, clubToken)).status).toBe(403);
    });
  }
});

describe("GET /api/admin/stats", () => {
  it("returns real overview totals, monthly revenue and the latest five orders", async () => {
    const before: any = await (await api("/api/admin/stats", adminToken)).json();

    const now = new Date();
    const previousMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15, 12));
    const currentMonthLabel = now.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
    const previousMonthLabel = previousMonth.toLocaleString("en-US", { month: "short", timeZone: "UTC" });

    // Only the active verified listing is live; the others are not.
    await makeListing({
      startsAt: new Date(Date.now() + 2 * HOUR),
      endsAt: new Date(Date.now() + 4 * HOUR),
    });
    await makeListing({
      startsAt: new Date(Date.now() - HOUR),
      endsAt: new Date(Date.now() + 2 * HOUR),
    });
    await makeListing({
      startsAt: new Date(Date.now() - 4 * HOUR),
      endsAt: new Date(Date.now() - HOUR),
    });
    await makeListing({
      startsAt: new Date(Date.now() - 4 * HOUR),
      endsAt: new Date(Date.now() + 2 * HOUR),
      cancelledAt: new Date(),
    });
    await makeListing({ status: "draft" });
    await makeListing({ status: "pending_verification" });

    await prisma.user.create({
      data: {
        username: `${PREFIX}-extra`,
        email: `${PREFIX}-extra@feup.pt`,
        passwordHash: await Bun.password.hash(PASSWORD, { algorithm: "argon2id" }),
        country: "PT",
        role: "BUYER",
      },
    });

    const newest = await makeOrder(100, { createdAt: new Date(Date.now() - 100) });
    await makeOrder(50, { createdAt: new Date(Date.now() - 1_000) });
    await makeOrder(70, { createdAt: previousMonth, paidAt: previousMonth });
    await makeOrder(30, { createdAt: new Date(Date.now() - 3_000) });
    await makeOrder(25, { createdAt: new Date(Date.now() - 4_000) });
    await makeOrder(15, { createdAt: new Date(Date.now() - 5_000) });
    await makeOrder(999, { createdAt: new Date(), paymentStatus: "pending" });

    const response = await api("/api/admin/stats", adminToken);
    expect(response.status).toBe(200);
    const after: any = await response.json();

    expect(roundCents(after.totalRevenue - before.totalRevenue)).toBe(290);
    expect(after.completedOrders - before.completedOrders).toBe(6);
    expect(after.totalUsers - before.totalUsers).toBe(1);
    expect(after.liveAuctions - before.liveAuctions).toBe(1);

    expect(after.revenueByMonth).toHaveLength(12);
    const beforeByMonth = new Map(before.revenueByMonth.map((point: any) => [point.month, point.revenue]));
    const currentRevenue =
      after.revenueByMonth.find((point: any) => point.month === currentMonthLabel).revenue -
      (beforeByMonth.get(currentMonthLabel) as number);
    const previousRevenue =
      after.revenueByMonth.find((point: any) => point.month === previousMonthLabel).revenue -
      (beforeByMonth.get(previousMonthLabel) as number);
    expect(roundCents(currentRevenue)).toBe(220);
    expect(roundCents(previousRevenue)).toBe(70);

    expect(after.recentOrders).toHaveLength(5);
    expect(after.recentOrders[0]).toMatchObject({
      id: newest.id,
      itemName: newest.itemName,
      buyerUsername: `${PREFIX}-buyer`,
      amount: 100,
      paymentStatus: "paid",
    });
    expect(typeof after.recentOrders[0].amount).toBe("number");
    expect(after.recentOrders.every((order: any) => order.paymentStatus === "paid")).toBe(true);
  });
});

describe("GET /api/admin/analytics", () => {
  it("returns real auction status and sales statistics", async () => {
    const before: any = await (await api("/api/admin/analytics", adminToken)).json();

    await makeListing({
      startsAt: new Date(Date.now() + 2 * HOUR),
      endsAt: new Date(Date.now() + 4 * HOUR),
    });
    await makeListing({
      startsAt: new Date(Date.now() - HOUR),
      endsAt: new Date(Date.now() + 2 * HOUR),
    });
    await makeListing({
      startsAt: new Date(Date.now() - 4 * HOUR),
      endsAt: new Date(Date.now() - HOUR),
    });
    await makeListing({
      startsAt: new Date(Date.now() - 4 * HOUR),
      endsAt: new Date(Date.now() + 2 * HOUR),
      cancelledAt: new Date(),
    });
    // Drafts are not auctions and do not appear in the analytics totals.
    await makeListing({ status: "draft" });

    const now = new Date();
    const currentMonthLabel = now.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
    await makeOrder(200, { createdAt: now });

    const response = await api("/api/admin/analytics", adminToken);
    expect(response.status).toBe(200);
    const after: any = await response.json();

    expect(after.auctions.total - before.auctions.total).toBe(4);
    expect(after.auctions.scheduled - before.auctions.scheduled).toBe(1);
    expect(after.auctions.active - before.auctions.active).toBe(1);
    expect(after.auctions.completed - before.auctions.completed).toBe(1);
    expect(after.auctions.cancelled - before.auctions.cancelled).toBe(1);

    expect(after.sales.completedOrders - before.sales.completedOrders).toBe(1);
    expect(roundCents(after.sales.totalRevenue - before.sales.totalRevenue)).toBe(200);
    expect(after.sales.averageSalePrice).toBe(
      roundCents(after.sales.totalRevenue / after.sales.completedOrders)
    );

    expect(after.sales.revenueByMonth).toHaveLength(12);
    const beforePoint = before.sales.revenueByMonth.find((point: any) => point.month === currentMonthLabel);
    const afterPoint = after.sales.revenueByMonth.find((point: any) => point.month === currentMonthLabel);
    expect(roundCents(afterPoint.revenue - beforePoint.revenue)).toBe(200);
  });
});
