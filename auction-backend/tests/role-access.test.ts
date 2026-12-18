import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import jwt from "jsonwebtoken";

// No real emails or Stripe calls from this file.
process.env.RESEND_API_KEY = "re_test_role_access";
process.env.STRIPE_SECRET_KEY = "sk_test_role_access";

const { httpServer } = await import("../src/app");
const { prisma } = await import("../src/config/prisma");
const { evictRoom } = await import("../src/services/auction.service");

/**
 * Role-based access, checked route by route for every role: anonymous, BUYER, CLUB and ADMIN.
 * Everything this file creates uses the "test-role-access" prefix and is deleted at the end.
 */

const PORT = 3033;
const BASE_URL = `http://localhost:${PORT}`;
const PREFIX = "test-role-access";
const PASSWORD = "rolepassword123";

type Who = "anonymous" | "buyer" | "club" | "admin";
const tokens: Record<Who, string> = { anonymous: "", buyer: "", club: "", admin: "" };
let buyerUserId = 0;
let categoryId = 0;
let clubId = 0;
let listingId = 0;

async function createUser(name: string, role: "BUYER" | "CLUB" | "ADMIN") {
  const user = await prisma.user.create({
    data: {
      username: `${PREFIX}-${name}`,
      email: `${PREFIX}-${name}@example.com`,
      passwordHash: await Bun.password.hash(PASSWORD, { algorithm: "argon2id" }),
      country: "PT",
      role,
    },
  });
  if (role === "CLUB") {
    const club = await prisma.club.create({
      data: { userId: user.id, slug: `${PREFIX}-${name}`, name: `${PREFIX} ${name}`, status: "approved" },
    });
    clubId = club.id;
  }
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: user.email, password: PASSWORD }),
  });
  const data: any = await res.json();
  return { token: data.token as string, id: user.id };
}

async function cleanUp() {
  const listings = await prisma.listing.findMany({ where: { club: { slug: { startsWith: PREFIX } } }, select: { id: true } });
  for (const listing of listings) evictRoom(String(listing.id));
  await prisma.winner.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await prisma.bid.deleteMany({ where: { listing: { club: { slug: { startsWith: PREFIX } } } } });
  await prisma.listing.deleteMany({ where: { club: { slug: { startsWith: PREFIX } } } });
  await prisma.club.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: PREFIX } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
}

function call(who: Who, method: string, path: string, body?: unknown) {
  return fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      ...(tokens[who] ? { Authorization: `Bearer ${tokens[who]}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** Checks the status each role gets on one route. */
async function expectAccess(method: string, path: string, expected: Record<Who, number>, body?: unknown) {
  const actual: Partial<Record<Who, number>> = {};
  for (const who of Object.keys(expected) as Who[]) {
    actual[who] = (await call(who, method, path, body)).status;
  }
  expect(actual).toEqual(expected);
}

/** A verified, open auction of the test club with one bid on it. */
async function createAuctionWithBid() {
  const listing = await prisma.listing.create({
    data: {
      clubId,
      categoryId,
      title: `${PREFIX} item ${Date.now()}`,
      description: "An auction for the role access tests.",
      images: ["/images/items/sl-benfica/squad-front.png"],
      status: "verified",
      startingPrice: 100,
      verifiedAt: new Date(),
      auctionEndsAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  await prisma.bid.create({ data: { listingId: listing.id, bidder: `${PREFIX}-buyer`, amount: 150 } });
  return listing.id;
}

beforeAll(async () => {
  if (!httpServer.listening) httpServer.listen(PORT);
  await cleanUp(); // leftovers from an interrupted run

  categoryId = (await prisma.category.create({ data: { slug: PREFIX, name: `${PREFIX} category` } })).id;
  const buyer = await createUser("buyer", "BUYER");
  tokens.buyer = buyer.token;
  buyerUserId = buyer.id;
  tokens.club = (await createUser("club", "CLUB")).token;
  tokens.admin = (await createUser("admin", "ADMIN")).token;
  listingId = await createAuctionWithBid();
});

afterAll(async () => {
  await cleanUp();
  httpServer.close();
});

describe("admin routes: only admins", () => {
  const onlyAdmin = { anonymous: 401, buyer: 403, club: 403, admin: 200 };

  it("users", () => expectAccess("GET", "/api/admin/users", onlyAdmin));
  it("clubs", () => expectAccess("GET", "/api/admin/clubs", onlyAdmin));
  it("listings", () => expectAccess("GET", "/api/admin/listings", onlyAdmin));
  it("charities", () => expectAccess("GET", "/api/admin/charitable-organizations", onlyAdmin));

  it("a buyer cannot verify a listing, approve a club or change roles", async () => {
    const pending = await prisma.listing.create({
      data: {
        clubId,
        categoryId,
        title: `${PREFIX} pending ${Date.now()}`,
        description: "Waiting for the admin.",
        status: "pending_verification",
      },
    });
    expect((await call("buyer", "PATCH", `/api/admin/listings/${pending.id}/status`, { status: "verified" })).status).toBe(403);
    expect((await call("club", "PATCH", `/api/admin/listings/${pending.id}/status`, { status: "verified" })).status).toBe(403);
    expect((await prisma.listing.findUnique({ where: { id: pending.id } }))?.status).toBe("pending_verification");

    expect((await call("buyer", "PATCH", `/api/admin/clubs/${clubId}`, { status: "rejected" })).status).toBe(403);
    expect((await call("buyer", "PATCH", `/api/admin/users/${buyerUserId}`, { role: "ADMIN" })).status).toBe(403);
    expect((await prisma.user.findUnique({ where: { id: buyerUserId } }))?.role).toBe("BUYER");
  });
});

describe("club routes: only clubs", () => {
  it("own listings", () =>
    expectAccess("GET", "/api/clubs/me/listings", { anonymous: 401, buyer: 403, club: 200, admin: 403 }));
  it("sales", () => expectAccess("GET", "/api/clubs/me/sales", { anonymous: 401, buyer: 403, club: 200, admin: 403 }));
  it("only a club can create a listing", () =>
    expectAccess(
      "POST",
      "/api/clubs/me/listings",
      { anonymous: 401, buyer: 403, admin: 403, club: 201 },
      { categoryId, title: `${PREFIX} draft`, description: "A draft jersey listing." }
    ));
});

describe("buyer routes", () => {
  it("only buyers can bid", () =>
    expectAccess("POST", `/api/auction/${listingId}/bids`, { anonymous: 401, club: 403, admin: 403, buyer: 201 }, { amount: 200 }));
  it("the profile needs a login", () =>
    expectAccess("GET", "/api/users/me", { anonymous: 401, buyer: 200, club: 200, admin: 200 }));
  it("a buyer cannot open someone else's checkout", async () => {
    const winner = await prisma.winner.create({
      data: { itemName: `${PREFIX} item`, socketId: "socket", email: `${PREFIX}-someone@example.com`, winningBid: 100 },
    });
    expect((await call("buyer", "GET", `/api/checkout/${winner.id}`)).status).toBe(404);
    expect((await call("anonymous", "GET", `/api/checkout/${winner.id}`)).status).toBe(401);
  });
});

describe("tokens", () => {
  it("rejects a forged token", async () => {
    const forged = jwt.sign({ sub: String(buyerUserId) }, "not-the-real-secret", { algorithm: "HS256" });
    const res = await fetch(`${BASE_URL}/api/users/me`, { headers: { Authorization: `Bearer ${forged}` } });
    expect(res.status).toBe(401);
  });

  it("reads the role from the database, so a demoted admin loses access at once", async () => {
    const { token, id } = await createUser("demoted", "ADMIN");
    expect((await fetch(`${BASE_URL}/api/admin/users`, { headers: { Authorization: `Bearer ${token}` } })).status).toBe(200);
    await prisma.user.update({ where: { id }, data: { role: "BUYER" } });
    expect((await fetch(`${BASE_URL}/api/admin/users`, { headers: { Authorization: `Bearer ${token}` } })).status).toBe(403);
  });
});

describe("auction reset", () => {
  it("anyone can reset the demo auction", async () => {
    expect((await call("anonymous", "POST", "/api/auction/reset")).status).toBe(200);
    expect((await call("buyer", "POST", "/api/auction/reset?auctionId=demo")).status).toBe(200);
  });

  it("only an admin can reset a real auction, and the bids stay until then", async () => {
    const id = await createAuctionWithBid();
    const path = `/api/auction/reset?auctionId=${id}`;

    expect((await call("anonymous", "POST", path)).status).toBe(401);
    expect((await call("buyer", "POST", path)).status).toBe(403);
    expect((await call("club", "POST", path)).status).toBe(403);
    expect(await prisma.bid.count({ where: { listingId: id } })).toBe(1);

    expect((await call("admin", "POST", path)).status).toBe(200);
    expect(await prisma.bid.count({ where: { listingId: id } })).toBe(0);
  });
});
