import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { httpServer } from "../src/app";
import { prisma } from "../src/config/prisma";

/**
 * The public catalogue shows the most recently published auctions first (by verified_at).
 * Everything this file creates uses the "test-catalogue-order" prefix and is deleted at the end.
 */

const PORT = 3010;
const BASE_URL = `http://localhost:${PORT}`;
const PREFIX = "test-catalogue-order";

let clubId = 0;
let categoryId = 0;
let sequence = 0;

async function cleanUp() {
  await prisma.listing.deleteMany({ where: { club: { slug: { startsWith: PREFIX } } } });
  await prisma.club.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: PREFIX } });
}

async function makeVerifiedListing(verifiedAt: Date) {
  const listing = await prisma.listing.create({
    data: {
      clubId,
      categoryId,
      title: `${PREFIX} listing ${++sequence}`,
      description: "A jersey used in the catalogue ordering tests.",
      images: ["/images/items/sl-benfica/squad-front.png"],
      status: "verified",
      verifiedAt,
      startingPrice: 100,
      auctionStartsAt: new Date(verifiedAt.getTime()),
      auctionEndsAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });
  return listing.id;
}

beforeAll(async () => {
  if (!httpServer.listening) httpServer.listen(PORT);
  await cleanUp();

  const club = await prisma.club.create({ data: { slug: `${PREFIX}-club`, name: `${PREFIX} Club`, status: "approved" } });
  clubId = club.id;
  const category = await prisma.category.create({ data: { slug: PREFIX, name: `${PREFIX} category` } });
  categoryId = category.id;
});

afterAll(async () => {
  await cleanUp();
  httpServer.close();
});

describe("GET /api/listings: catalogue ordering", () => {
  it("shows the most recently published auctions first, not the oldest", async () => {
    const now = Date.now();
    const HOUR = 60 * 60 * 1000;

    // Created in an order that doesn't match publication order, so verified_at must decide.
    const middle = await makeVerifiedListing(new Date(now - 2 * HOUR));
    const newest = await makeVerifiedListing(new Date(now - 1 * HOUR));
    const oldest = await makeVerifiedListing(new Date(now - 3 * HOUR));
    const tied = await makeVerifiedListing(new Date(now - 1 * HOUR));

    const res = await fetch(`${BASE_URL}/api/listings`);
    expect(res.status).toBe(200);
    const data: any[] = await res.json();
    const ids = data.map((listing) => listing.id);
    const own = ids.filter((id) => [oldest, middle, newest, tied].includes(id));

    // newest and tied share the latest verified_at, so the most recently created wins the tie
    expect(own).toEqual([tied, newest, middle, oldest]);
    expect(ids.indexOf(tied)).toBeLessThan(ids.indexOf(oldest));
  });
});
