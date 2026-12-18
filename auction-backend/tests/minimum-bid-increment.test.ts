import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { httpServer } from "../src/app";
import { prisma } from "../src/config/prisma";
import { evictRoom, MIN_BID_INCREMENT } from "../src/services/auction.service";

let BASE_URL = "";
const PREFIX = "test-min-increment";
const PASSWORD = "minincpassword123";

let buyerToken = "";
let clubId = 0;
let categoryId = 0;

async function makeListing(startingPrice: number) {
  const listing = await prisma.listing.create({
    data: {
      clubId,
      categoryId,
      title: `${PREFIX} listing ${Date.now()}-${Math.random()}`,
      description: "Minimum increment test listing.",
      status: "verified",
      startingPrice,
      verifiedAt: new Date(Date.now() - 60_000),
      auctionStartsAt: new Date(Date.now() - 60_000),
      auctionEndsAt: new Date(Date.now() + 3_600_000),
    },
  });
  return listing.id;
}

async function bid(listingId: number, amount: unknown) {
  return fetch(`${BASE_URL}/api/auction/${listingId}/bids`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${buyerToken}` },
    body: JSON.stringify({ amount }),
  });
}

beforeAll(async () => {
  if (!httpServer.listening) {
    await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  }
  const address = httpServer.address();
  const port = typeof address === "object" && address ? address.port : 3000;
  BASE_URL = `http://127.0.0.1:${port}`;

  await prisma.listing.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await prisma.club.deleteMany({ where: { slug: PREFIX } });
  await prisma.category.deleteMany({ where: { slug: PREFIX } });

  const user = await prisma.user.create({
    data: {
      username: `${PREFIX}-buyer`,
      email: `${PREFIX}-buyer@feup.pt`,
      passwordHash: await Bun.password.hash(PASSWORD, { algorithm: "argon2id" }),
      country: "PT",
      role: "BUYER",
    },
  });
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: user.email, password: PASSWORD }),
  });
  buyerToken = ((await res.json()) as any).token;

  clubId = (await prisma.club.create({
    data: { slug: PREFIX, name: `${PREFIX} FC`, status: "approved" },
  })).id;
  categoryId = (await prisma.category.create({
    data: { slug: PREFIX, name: `${PREFIX} category` },
  })).id;
});

afterAll(async () => {
  await prisma.listing.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await prisma.club.deleteMany({ where: { slug: PREFIX } });
  await prisma.category.deleteMany({ where: { slug: PREFIX } });
});

describe("minimum bid increment is strictly enforced", () => {
  test("rejects a bid equal to the current highest bid", async () => {
    const id = await makeListing(100);
    expect((await bid(id, 100)).status).toBe(201);
    expect((await bid(id, 100)).status).toBe(400);
    evictRoom(String(id));
  });

  test("rejects a bid one cent below current + minimum increment", async () => {
    const id = await makeListing(100);
    expect((await bid(id, 100)).status).toBe(201);
    const below = 100 + MIN_BID_INCREMENT - 0.01;
    expect((await bid(id, below)).status).toBe(400);
    evictRoom(String(id));
  });

  test("accepts a bid exactly at current + minimum increment", async () => {
    const id = await makeListing(100);
    expect((await bid(id, 100)).status).toBe(201);
    const exact = 100 + MIN_BID_INCREMENT;
    const res = await bid(id, exact);
    expect(res.status).toBe(201);
    const data: any = await res.json();
    expect(data.auction.currentBid).toBe(exact);
    evictRoom(String(id));
  });

  test("accepts a bid one cent above current + minimum increment", async () => {
    const id = await makeListing(100);
    expect((await bid(id, 100)).status).toBe(201);
    const above = 100 + MIN_BID_INCREMENT + 0.01;
    expect((await bid(id, above)).status).toBe(201);
    evictRoom(String(id));
  });

  test("rejects amounts with more than 2 decimal places", async () => {
    const id = await makeListing(100);
    expect((await bid(id, 100)).status).toBe(201);
    const res = await bid(id, 101.005);
    expect(res.status).toBe(400);
    const data: any = await res.json();
    expect(data.error).toMatch(/2 decimal places/);
    evictRoom(String(id));
  });

  test("rejects a first bid below the starting price", async () => {
    const id = await makeListing(100);
    expect((await bid(id, 99)).status).toBe(400);
    evictRoom(String(id));
  });

  test("accepts a first bid equal to the starting price", async () => {
    const id = await makeListing(100);
    expect((await bid(id, 100)).status).toBe(201);
    evictRoom(String(id));
  });
});